#!/usr/bin/env bash
# ============================================================
# AI Darasa — installation complète sur un VPS Ubuntu
#
#     sudo bash /var/www/aidarasa/deploy/installer.sh
#
# Ce script fait les étapes 2 à 7 du guide DEPLOIEMENT.md d'un seul geste :
# mémoire d'appoint, Node.js, Nginx, PM2, pare-feu, compilation, démarrage.
#
# Il est RELANÇABLE sans risque : chaque étape vérifie d'abord si elle a déjà
# été faite. En cas d'erreur, corrigez et relancez — il reprendra là où il en
# était plutôt que de tout refaire.
#
# Il s'arrête et vous rend la main aux deux seuls moments où il ne peut pas
# décider à votre place : la récupération du code (vos identifiants GitHub)
# et le fichier .env (vos secrets). Le certificat HTTPS reste à part, parce
# qu'il exige que le domaine pointe déjà sur la machine.
# ============================================================

set -euo pipefail

APP="/var/www/aidarasa"
UTILISATEUR="${SUDO_USER:-$(id -un)}"
DEPOT="git@github.com:goodlustfrance-hash/ai-darasa.git"

vert()  { printf '\033[32m%s\033[0m\n' "$*"; }
jaune() { printf '\033[33m%s\033[0m\n' "$*"; }
rouge() { printf '\033[31m%s\033[0m\n' "$*"; }
etape() { printf '\n\033[1m── %s\033[0m\n' "$*"; }

if [ "$(id -u)" -ne 0 ]; then
  rouge "À lancer avec sudo :  sudo bash $0"
  exit 1
fi

if [ "$UTILISATEUR" = "root" ]; then
  jaune "Vous êtes connecté en root."
  jaune "L'application tournera sous root, ce qui est déconseillé : une faille"
  jaune "dans une dépendance donnerait alors la machine entière."
  jaune "Créez plutôt un utilisateur dédié (étape 1 du guide), puis relancez."
  read -r -p "Continuer quand même en root ? [o/N] " reponse
  [ "$reponse" = "o" ] || [ "$reponse" = "O" ] || exit 1
fi

# ── Mémoire d'appoint ───────────────────────────────────────────────────────
# La compilation demande environ 1,5 Go. Sans échange, sur un petit VPS, elle
# s'interrompt sur un « Killed » qui n'explique rien.
etape "Mémoire"
RAM_MO=$(free -m | awk '/^Mem:/ {print $2}')
if [ "$(swapon --show --noheadings | wc -l)" -gt 0 ]; then
  vert "Fichier d'échange déjà en place."
elif [ "$RAM_MO" -ge 3800 ]; then
  vert "${RAM_MO} Mo de RAM : échange inutile."
else
  echo "${RAM_MO} Mo de RAM — création d'un fichier d'échange de 2 Go."
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  vert "Fichier d'échange actif, et rétabli à chaque redémarrage."
fi

# ── Paquets système ─────────────────────────────────────────────────────────
etape "Node.js, Nginx, git"
# Next.js 14 se contente de Node 18.17, mais deux dépendances installées ici
# — `openai` et `@supabase/*` — déclarent exiger Node 22. Sur une version
# inférieure, npm se contente d'un avertissement et la compilation passe :
# la panne n'apparaîtrait qu'à l'exécution, sur une fonctionnalité précise.
# On installe donc la version qu'elles réclament.
VERSION_NODE=0
command -v node >/dev/null 2>&1 && VERSION_NODE=$(node -v | sed 's/^v//' | cut -d. -f1)
if [ "$VERSION_NODE" -ge 22 ] 2>/dev/null; then
  vert "Node $(node -v) déjà installé."
else
  [ "$VERSION_NODE" -gt 0 ] 2>/dev/null \
    && echo "Node v$VERSION_NODE présent — mise à niveau vers la 22." \
    || echo "Installation de Node.js 22."
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash - >/dev/null
  apt-get install -y nodejs >/dev/null
  # Les modules natifs compilés pour l'ancienne version ne sont plus valides.
  [ -d "$APP/node_modules" ] && rm -rf "$APP/node_modules"
  vert "Node $(node -v) installé."
fi

apt-get install -y git nginx >/dev/null
vert "git et Nginx en place."

command -v pm2 >/dev/null 2>&1 || npm install -g pm2 >/dev/null
vert "PM2 $(pm2 -v) en place."

# ── Pare-feu ────────────────────────────────────────────────────────────────
# L'ordre compte : sans la règle SSH, activer ufw vous ferme la porte.
#
# Les ports sont désignés par leur numéro plutôt que par le profil applicatif
# « Nginx Full » : ce profil n'existe que si Nginx est installé, et une règle
# refusée ferait échouer l'activation — pare-feu inactif sans qu'on le voie.
etape "Pare-feu"
if command -v ufw >/dev/null 2>&1; then
  ufw allow OpenSSH >/dev/null
  ufw allow 80/tcp  >/dev/null
  ufw allow 443/tcp >/dev/null
  ufw --force enable >/dev/null
  vert "SSH, HTTP et HTTPS ouverts, le reste fermé."
else
  jaune "ufw absent — pare-feu non configuré."
fi

# ── Le code ─────────────────────────────────────────────────────────────────
etape "Code source"
mkdir -p /var/www
chown "$UTILISATEUR:$UTILISATEUR" /var/www
mkdir -p /var/log/aidarasa
chown "$UTILISATEUR:$UTILISATEUR" /var/log/aidarasa

if [ ! -d "$APP/.git" ]; then
  rouge "Le code n'est pas encore sur la machine."
  echo
  echo "Le dépôt est privé. La façon propre de le récupérer sur un serveur est"
  echo "une CLÉ DE DÉPLOIEMENT : une clé en lecture seule, propre à ce dépôt,"
  echo "dont la moitié secrète ne quitte jamais cette machine. Contrairement à"
  echo "un jeton d'accès, elle n'ouvre rien d'autre que ce dépôt, et elle évite"
  echo "toute ressaisie aux déploiements suivants."
  echo
  echo "En votre nom (pas en root) :"
  echo
  echo "  1. Générer la clé :"
  echo "         ssh-keygen -t ed25519 -C 'vps-aidarasa' -f ~/.ssh/id_ed25519 -N ''"
  echo
  echo "  2. Afficher la moitié PUBLIQUE — c'est la seule qui se copie :"
  echo "         cat ~/.ssh/id_ed25519.pub"
  echo
  echo "  3. Sur GitHub : dépôt ai-darasa → Settings → Deploy keys →"
  echo "     Add deploy key. Collez la ligne, titre « VPS Hostinger »,"
  echo "     LAISSEZ « Allow write access » DÉCOCHÉ."
  echo
  echo "  4. Récupérer le code :"
  echo "         git clone $DEPOT $APP"
  echo
  echo "Puis relancez ce script."
  exit 1
fi
chown -R "$UTILISATEUR:$UTILISATEUR" "$APP"
vert "Code présent — $(cd "$APP" && git log -1 --pretty='%h %s')"

# ── Secrets ─────────────────────────────────────────────────────────────────
etape "Variables d'environnement"
if [ ! -f "$APP/.env" ]; then
  cp "$APP/.env.example" "$APP/.env"
  chown "$UTILISATEUR:$UTILISATEUR" "$APP/.env"
  chmod 600 "$APP/.env"
  rouge "Fichier .env créé, mais VIDE."
  echo
  echo "    nano $APP/.env"
  echo
  echo "À remplir au minimum : DATABASE_URL, ENCRYPTION_KEY, NEXT_PUBLIC_APP_URL."
  echo
  jaune "ENCRYPTION_KEY se recopie À L'IDENTIQUE depuis votre .env actuel :"
  jaune "elle déchiffre les clés API de vos clients. En générer une nouvelle"
  jaune "les rendrait toutes illisibles."
  echo
  echo "Puis relancez ce script."
  exit 1
fi
chmod 600 "$APP/.env"

manquantes=""
for cle in DATABASE_URL ENCRYPTION_KEY NEXT_PUBLIC_APP_URL; do
  grep -qE "^${cle}=.+" "$APP/.env" || manquantes="$manquantes $cle"
done
if [ -n "$manquantes" ]; then
  rouge "Variables vides dans $APP/.env :$manquantes"
  echo "Complétez-les puis relancez."
  exit 1
fi

# Le cas du .env recopié depuis le poste de développement. NEXT_PUBLIC_APP_URL
# y vaut « http://localhost:3000 » : le server_name de Nginx en serait déduit
# comme « localhost », le site deviendrait injoignable, et les codes
# d'intégration iframe pointeraient chez le visiteur. Cette valeur étant figée
# à la compilation, l'erreur ne se rattrape pas d'un simple redémarrage.
if grep -qE '^NEXT_PUBLIC_APP_URL=.*(localhost|127\.0\.0\.1)' "$APP/.env"; then
  rouge "NEXT_PUBLIC_APP_URL pointe encore sur localhost."
  echo
  echo "C'est la valeur du poste de développement. Sur le serveur elle doit"
  echo "porter le domaine public, sans quoi Nginx écoutera « localhost » et"
  echo "les codes d'intégration renverront les visiteurs chez eux."
  echo
  echo "    sed -i 's#^NEXT_PUBLIC_APP_URL=.*#NEXT_PUBLIC_APP_URL=https://VOTRE-DOMAINE#' $APP/.env"
  echo
  echo "Puis relancez ce script."
  exit 1
fi
vert "Les variables obligatoires sont renseignées."

# ── Compilation ─────────────────────────────────────────────────────────────
etape "Dépendances et compilation (deux à cinq minutes)"
sudo -u "$UTILISATEUR" bash -c "cd '$APP' && npm ci && npm run build"
vert "Compilation réussie."

# ── Démarrage ───────────────────────────────────────────────────────────────
etape "Serveur"
if sudo -u "$UTILISATEUR" pm2 describe aidarasa >/dev/null 2>&1; then
  sudo -u "$UTILISATEUR" pm2 reload aidarasa --update-env
  vert "Serveur rechargé."
else
  sudo -u "$UTILISATEUR" bash -c "cd '$APP' && pm2 start ecosystem.config.js"
  vert "Serveur démarré."
fi
sudo -u "$UTILISATEUR" pm2 save >/dev/null

# Remonte tout seul après un redémarrage de la machine.
env PATH="$PATH:/usr/bin" pm2 startup systemd -u "$UTILISATEUR" --hp "/home/$UTILISATEUR" >/dev/null 2>&1 || true
vert "Relance automatique au démarrage du VPS activée."

# ── Nginx ───────────────────────────────────────────────────────────────────
etape "Nginx"
cp "$APP/deploy/nginx-aidarasa.conf" /etc/nginx/sites-available/aidarasa

# Le domaine est lu dans .env plutôt que codé en dur : un server_name qui ne
# correspond pas au domaine réel donne un site injoignable sans message clair.
DOMAINE=$(grep -E '^NEXT_PUBLIC_APP_URL=' "$APP/.env" | sed -E 's#.*https?://##; s#/.*##; s/^www\.//')
if [ -n "$DOMAINE" ] && [ "$DOMAINE" != "aidarasa.com" ]; then
  sed -i "s/aidarasa\.com/$DOMAINE/g" /etc/nginx/sites-available/aidarasa
  vert "Domaine repris depuis .env : $DOMAINE"
fi

ln -sf /etc/nginx/sites-available/aidarasa /etc/nginx/sites-enabled/aidarasa
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx
vert "Nginx en façade, délai d'attente porté à 300 s."

# ── Vérification ────────────────────────────────────────────────────────────
etape "Vérification"
sleep 3
if curl -fsS -o /dev/null -w '%{http_code}' http://127.0.0.1:3000 | grep -qE '^(200|30[0-9])$'; then
  vert "Le serveur répond."
else
  rouge "Le serveur ne répond pas encore. Journaux :"
  rouge "    pm2 logs aidarasa --lines 50"
  exit 1
fi

cat <<FIN

$(vert '✅ Installation terminée.')

Il reste une étape, et elle ne peut pas être faite avant vous : le certificat
HTTPS exige que $DOMAINE pointe déjà sur cette machine.

  1. Chez Hostinger, faites pointer les enregistrements A de @ et www vers :
         $(curl -fsS --max-time 5 https://api.ipify.org 2>/dev/null || echo "l'IP de ce VPS")

  2. Vérifiez la propagation (l'IP affichée doit être celle du VPS) :
         dig +short $DOMAINE

  3. Demandez le certificat :
         sudo apt-get install -y certbot python3-certbot-nginx
         sudo certbot --nginx -d $DOMAINE -d www.$DOMAINE

Tant que le certificat n'est pas émis, le site s'affiche mais la CONNEXION AUX
COMPTES échoue : les cookies de session sont posés en « secure » et ne voyagent
pas sur du HTTP simple. C'est attendu, pas une panne.

En cas de doute :  bash $APP/deploy/diagnostic.sh
FIN
