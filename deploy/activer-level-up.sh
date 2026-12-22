#!/usr/bin/env bash
# Lancer en root sur le VPS après mise à jour du dépôt. Aucun changement
# du serveur virtuel principal ni des certificats existants d'aidarasa.com.
set -euo pipefail
[[ $EUID == 0 ]] || { echo "Lancer en root sur le VPS."; exit 1; }
cd /var/www/aidarasa
org=level-up-dermo-solution
host=$org.aidarasa.com
webroot=/var/www/acme-aidarasa
conf=/etc/nginx/sites-enabled/$host.conf
cert=/etc/letsencrypt/live/$host
for outil in nginx certbot curl sudo; do command -v "$outil" >/dev/null; done
getent ahostsv4 "$host" | grep -F '191.215.40.128 ' >/dev/null || {
  echo "DNS du sous-domaine indisponible sur le VPS. Réessayer après propagation."
  exit 1
}
nginx -t
mkdir -p "$webroot/.well-known/acme-challenge"
tmp=$(mktemp -d)
trap 'rm -f "$tmp/http" "$tmp/https"; rmdir "$tmp"' EXIT
cat > "$tmp/http" <<EOF
server {
    listen 80;
    server_name $host;
    location ^~ /.well-known/acme-challenge/ { root $webroot; }
    location / { return 301 https://$host\$request_uri; }
}
EOF
cat "$tmp/http" > "$tmp/https"
cat >> "$tmp/https" <<EOF
server {
    listen 443 ssl;
    server_name $host;
    ssl_certificate $cert/fullchain.pem;
    ssl_certificate_key $cert/privkey.pem;
    access_log off;
    add_header Referrer-Policy no-referrer always;
    location = / { return 302 https://aidarasa.com/formations?org=$org; }
    location ~ ^/[a-z0-9-]+(/[a-z0-9]+)?/?$ {
        return 302 https://aidarasa.com/$org\$uri\$is_args\$args;
    }
    location / { return 404; }
}
EOF
if [[ -L $conf ]] || { [[ -e $conf ]] && ! cmp -s "$tmp/http" "$conf" && ! cmp -s "$tmp/https" "$conf"; }; then
  echo "Configuration existante à vérifier avant activation : $conf"
  exit 1
fi
if [[ ! -e $conf ]]; then
  install -m 644 "$tmp/http" "$conf"
  if ! nginx -t; then rm -f "$conf"; exit 1; fi
fi
systemctl reload nginx
certbot certonly --non-interactive --webroot -w "$webroot" -d "$host" \
  --cert-name "$host" --keep-until-expiring --deploy-hook 'systemctl reload nginx'
if ! cmp -s "$tmp/https" "$conf"; then
  install -m 644 "$tmp/https" "$conf"
  if ! nginx -t; then install -m 644 "$tmp/http" "$conf"; exit 1; fi
  systemctl reload nginx
fi
verifier() {
  local cible
  cible=$(curl -fsS --retry 3 --max-time 15 -o /dev/null -w '%{redirect_url}' "https://$host/$1")
  [[ $cible == "https://aidarasa.com/$2" ]] || { echo "Redirection incorrecte pour /$1"; exit 1; }
}
verifier "" "formations?org=$org"
verifier "formation" "$org/formation"
verifier "formation/k7m2x9qtbn" "$org/formation/k7m2x9qtbn"

# Ne jamais exécuter le build, PM2 ou les écritures du dépôt en root.
sudo -u darasa bash -c '
  set -eu
  fichier=.env.production.local
  cle=NEXT_PUBLIC_DOMAINES_FORMATEURS
  if grep -q "^$cle=" "$fichier" 2>/dev/null; then
    grep -Fxq "$cle=$1" "$fichier" || { echo "Vérifier la liste existante dans $fichier"; exit 1; }
  else
    printf "\n%s=%s\n" "$cle" "$1" >> "$fichier"
  fi
' bash "$org"
sudo -iu darasa bash -c 'cd /var/www/aidarasa && npm run build && pm2 reload aidarasa --update-env && pm2 save && pm2 list'
curl -fsSL --retry 4 --retry-connrefused --max-time 30 "https://$host/" -o /dev/null
echo "Catalogue accessible sur https://$host/"
