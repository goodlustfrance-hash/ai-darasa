#!/usr/bin/python3 -I
"""Provisionnement HTTPS des organismes actifs, sans identifiants DNS ou SQL."""
import argparse
import json
import os
from pathlib import Path
import re
import socket
import subprocess
import sys
import time
from urllib.request import Request, urlopen

STATE = Path("/var/lib/aidarasa-domaines")
NGINX = Path("/etc/nginx/sites-enabled")
ROOT = Path("/var/www/acme-aidarasa")
BIN = Path("/usr/local/sbin/aidarasa-domaines")
CRON = Path("/etc/cron.d/aidarasa-domaines")
IP = "191.215.40.128"
RESERVED = set("""
www formation autodiscover autoconfig mail smtp imap pop pop3 webmail ftp
admin ns1 ns2 support cdn about admin-pro admin-super api contact embed faq
formations l login preview privacy register settings share student tarifs
terms verify-email public
""".split())


def valid(name):
    return (isinstance(name, str) and len(name) <= 63 and name not in RESERVED
            and bool(re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", name)))


def run(*args, timeout=40):
    return subprocess.run(args, check=True, timeout=timeout, stdout=subprocess.PIPE,
                          text=True).stdout.strip()


def write(path, data, mode=0o644):
    tmp = path.with_name("." + path.name + ".tmp")
    tmp.write_text(data, encoding="utf-8")
    tmp.chmod(mode)
    tmp.replace(path)


def install_conf(path, content):
    if path.is_symlink():
        raise RuntimeError(f"Lien existant : {path}")
    if path.exists():
        if path.read_text() != content:
            raise RuntimeError(f"Configuration différente : {path}")
        return
    write(path, content)
    try:
        run("nginx", "-t")
        run("systemctl", "reload", "nginx")
    except Exception:
        path.unlink()
        raise


def config(name):
    if not valid(name):
        raise ValueError("Nom non autorisé")
    host = name + ".aidarasa.com"
    return f"""server {{
    listen 443 ssl;
    server_name {host};
    ssl_certificate /etc/letsencrypt/live/{host}/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/{host}/privkey.pem;
    access_log off;
    add_header Referrer-Policy no-referrer always;
    location = / {{ return 302 https://aidarasa.com/formations?org={name}; }}
    location ~ ^/[a-z0-9-]+(/[a-z0-9]+)?/?$ {{
        return 302 https://aidarasa.com/{name}$uri$is_args$args;
    }}
    location / {{ return 404; }}
}}
"""


def verified(name):
    host = name + ".aidarasa.com"
    for path, target in [("", f"formations?org={name}"),
                         ("cours", f"{name}/cours"),
                         ("cours/k7m2x9qtbn", f"{name}/cours/k7m2x9qtbn")]:
        redirect = run("curl", "-fsS", "--max-time", "8", "--resolve",
                       f"{host}:443:{IP}", "-o", "/dev/null", "-w",
                       "%{http_code} %{redirect_url}", f"https://{host}/{path}")
        if redirect != f"302 https://aidarasa.com/{target}":
            raise RuntimeError("Redirection inattendue")


def provision(name):
    if not valid(name):
        raise ValueError("Nom non autorisé")
    host = name + ".aidarasa.com"
    if set(socket.gethostbyname_ex(host)[2]) != {IP}:
        raise RuntimeError("DNS indisponible ou externe")
    conf = NGINX / f"aidarasa-auto-{name}.conf"
    # Les sites manuels (notamment Level Up) restent totalement indépendants.
    if not conf.exists() and re.search(
            r"\bserver_name\s+[^;]*?(?<![\w.-])" + re.escape(host) + r"(?=\s|;)",
            run("nginx", "-T")):
        verified(name)
        return
    if not conf.exists():
        run("certbot", "certonly", "--non-interactive", "--webroot", "-w", str(ROOT),
            "-d", host, "--cert-name", host, "--keep-until-expiring",
            "--deploy-hook", "systemctl reload nginx", timeout=180)
        install_conf(conf, config(name))
        time.sleep(2)
    verified(name)


def sync():
    request = Request("https://aidarasa.com/api/public/organizations",
                      headers={"Cache-Control": "no-cache"})
    with urlopen(request, timeout=12) as response:
        if response.url != request.full_url:
            raise RuntimeError("Redirection inattendue de la liste des organismes")
        names = {o["slug"] for o in json.load(response)["organizations"] if valid(o.get("slug"))}
    if not names:
        raise RuntimeError("Liste vide, état précédent conservé")
    file = STATE / "actifs"
    active = set(file.read_text().splitlines()) & names if file.exists() else set()
    attempts = 0
    for name in sorted(names):
        stamp = STATE / ("controle-" + name)
        # Éviter de solliciter Certbot à chaque passage après une erreur.
        if stamp.exists() and time.time() - stamp.stat().st_mtime < (3600 if name in active else 900):
            continue
        if name not in active:
            if attempts >= 5:
                continue
            attempts += 1
        try:
            provision(name)
            active.add(name)
            print(name, "HTTPS OK", flush=True)
        except Exception as exc:
            active.discard(name)
            print(name, str(exc), file=sys.stderr)
        write(file, "".join(s + "\n" for s in sorted(active)))
        stamp.touch()
    write(file, "".join(s + "\n" for s in sorted(active)))


def install():
    (ROOT / ".well-known/acme-challenge").mkdir(parents=True, exist_ok=True)
    install_conf(NGINX / "aidarasa-domaines.conf", r"""server {
    listen 80;
    server_name ~^[a-z0-9-]+\.aidarasa\.com$;
    access_log off;
    location ^~ /.well-known/acme-challenge/ { root /var/www/acme-aidarasa; }
    location / { return 301 https://$host$request_uri; }
}
server {
    listen 443 ssl;
    server_name ~^[a-z0-9-]+\.aidarasa\.com$;
    ssl_reject_handshake on;
    return 404;
}
""")
    write(BIN, Path(__file__).read_text(), 0o755)
    write(CRON, "PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin\n"
          "*/2 * * * * root /usr/local/sbin/aidarasa-domaines 2>&1 | /usr/bin/logger -t aidarasa-domaines\n")
    run("systemctl", "is-active", "cron")


if __name__ == "__main__":
    import fcntl
    parser = argparse.ArgumentParser()
    parser.add_argument("--install", action="store_true")
    args = parser.parse_args()
    if os.geteuid() != 0:
        sys.exit("Exécution administrateur requise")
    STATE.mkdir(mode=0o755, exist_ok=True)
    with (STATE / "lock").open("w") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            sys.exit("Synchronisation en cours")
        if args.install:
            install()
        else:
            sync()
