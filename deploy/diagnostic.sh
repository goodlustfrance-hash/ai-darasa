#!/usr/bin/env bash
# ============================================================
# AI Darasa — état de santé du serveur
#
#     bash /var/www/aidarasa/deploy/diagnostic.sh
#
# Rassemble en une page tout ce qu'il faut pour comprendre une panne :
# version installée, état du serveur, état de Nginx, dernières erreurs.
# Le résultat est fait pour être copié-collé tel quel dans une demande d'aide.
#
# ⚠️ AUCUN SECRET N'EST AFFICHÉ. Les variables d'environnement sont montrées
#    par leur NOM et par « rempli / vide » seulement — jamais leur valeur.
#    Vous pouvez coller la sortie sans la relire ligne à ligne.
# ============================================================

set -uo pipefail   # pas de -e : un diagnostic doit aller au bout malgré les erreurs

APP="/var/www/aidarasa"
titre() { printf '\n\033[1m── %s ──────────────────────────\033[0m\n' "$*"; }

titre "Machine"
echo "Date        : $(date '+%Y-%m-%d %H:%M:%S %Z')"
echo "Système     : $(. /etc/os-release 2>/dev/null && echo "$PRETTY_NAME")"
echo "Node        : $(node -v 2>/dev/null || echo 'ABSENT')"
echo "npm         : $(npm -v 2>/dev/null || echo 'ABSENT')"
echo "PM2         : $(pm2 -v 2>/dev/null || echo 'ABSENT')"
echo "Nginx       : $(nginx -v 2>&1 | sed 's#nginx version: ##' || echo 'ABSENT')"

titre "Mémoire et disque"
free -h
echo
df -h / | tail -n +1

titre "Version déployée"
if [ -d "$APP/.git" ]; then
  git -C "$APP" log -1 --pretty='%h  %ad  %s' --date=short
  modif=$(git -C "$APP" status --porcelain | wc -l)
  [ "$modif" -eq 0 ] && echo "Dossier conforme au dépôt." \
                     || echo "⚠️  $modif fichier(s) modifié(s) à la main sur le serveur — ils seront écrasés au prochain déploiement."
  [ -d "$APP/.next" ] && echo "Compilation présente ($(date -r "$APP/.next" '+%Y-%m-%d %H:%M'))" \
                      || echo "⚠️  Aucune compilation : npm run build n'a jamais abouti."
else
  echo "⚠️  $APP n'est pas un dépôt git."
fi

titre "Variables d'environnement (noms seulement)"
if [ -f "$APP/.env" ]; then
  # Seul l'état est révélé, jamais la valeur.
  while IFS= read -r ligne; do
    case "$ligne" in ''|'#'*) continue ;; esac
    nom="${ligne%%=*}"
    valeur="${ligne#*=}"
    if [ -n "$valeur" ]; then printf '  %-28s rempli\n' "$nom"
    else                      printf '  %-28s VIDE\n'   "$nom"; fi
  done < "$APP/.env"
  echo
  echo "Droits du fichier : $(stat -c '%a %U:%G' "$APP/.env")  (600 attendu)"
else
  echo "⚠️  $APP/.env introuvable — l'application tournera en mode démonstration."
fi

titre "Serveur applicatif"
pm2 list 2>/dev/null || echo "PM2 ne répond pas."
echo
code=$(curl -fsS -o /dev/null -w '%{http_code}' --max-time 10 http://127.0.0.1:3000 2>/dev/null || echo "aucune réponse")
echo "http://127.0.0.1:3000 → $code"

titre "Nginx"
nginx -t 2>&1
echo
ls -l /etc/nginx/sites-enabled/ 2>/dev/null
echo
if grep -q 'listen 443' /etc/nginx/sites-available/aidarasa 2>/dev/null; then
  echo "HTTPS : configuré."
else
  echo "⚠️  HTTPS absent — la connexion aux comptes ne peut pas fonctionner"
  echo "    (cookies de session en « secure »). Voir certbot, étape 8 du guide."
fi

titre "Base de données"
if [ -f "$APP/.env" ] && grep -qE '^DATABASE_URL=.+' "$APP/.env"; then
  # L'hôte et le port suffisent à diagnostiquer ; identifiants et base sont écartés.
  hote=$(grep -E '^DATABASE_URL=' "$APP/.env" | sed -E 's#.*@##; s#/.*##')
  serveur="${hote%%:*}"
  port="${hote##*:}"
  [ "$port" = "$serveur" ] && port=3306
  echo "Hôte : $serveur:$port"
  if command -v nc >/dev/null 2>&1; then
    nc -z -w 5 "$serveur" "$port" 2>/dev/null \
      && echo "Port joignable depuis ce VPS." \
      || echo "⚠️  Port injoignable : autorisez l'IP de ce VPS côté hébergeur de la base."
  fi
else
  echo "DATABASE_URL non renseignée."
fi

titre "30 dernières erreurs applicatives"
tail -n 30 /var/log/aidarasa/erreur.log 2>/dev/null || echo "Aucun journal d'erreur."

titre "Adresse publique"
echo "IP du VPS   : $(curl -fsS --max-time 5 https://api.ipify.org 2>/dev/null || echo 'indéterminée')"
if [ -f "$APP/.env" ]; then
  dom=$(grep -E '^NEXT_PUBLIC_APP_URL=' "$APP/.env" | sed -E 's#.*https?://##; s#/.*##')
  [ -n "$dom" ] && echo "DNS $dom  : $(dig +short "$dom" 2>/dev/null | tr '\n' ' ' || echo 'dig absent')"
fi

printf '\n\033[1mFin du diagnostic — cette sortie ne contient aucun secret.\033[0m\n'
