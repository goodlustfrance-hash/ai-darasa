#!/usr/bin/env bash
# ============================================================
# AI Darasa — mise en ligne d'une nouvelle version
#
# À lancer SUR LE VPS, depuis n'importe où :
#     /var/www/aidarasa/deploy/deployer.sh
#
# Ce script ne fait rien d'irréversible : il récupère le code, réinstalle
# les dépendances, compile, et recharge le serveur. Il s'arrête à la
# première erreur — mieux vaut une version non déployée qu'une version
# à moitié déployée.
# ============================================================

set -euo pipefail

APP="/var/www/aidarasa"
BRANCHE="${1:-main}"

cd "$APP"

echo "→ Récupération de la branche $BRANCHE"
git fetch origin "$BRANCHE"
# `reset --hard` plutôt que `pull` : le serveur doit être le reflet exact du
# dépôt. Une modification faite à la main directement sur la machine serait
# écrasée ici — c'est voulu, elle n'aurait aucune trace ailleurs.
git reset --hard "origin/$BRANCHE"

echo "→ Dépendances"
# `npm ci` installe très exactement ce que décrit package-lock.json.
# `npm install` peut, lui, faire monter une version au passage.
npm ci

echo "→ Compilation"
# La compilation a besoin des dépendances de développement (TypeScript,
# Tailwind) : ne pas élaguer avant cette ligne.
npm run build

echo "→ Rechargement du serveur"
# `--update-env` : sans lui, PM2 relancerait le processus avec les variables
# d'environnement mémorisées au tout premier démarrage.
pm2 reload aidarasa --update-env
pm2 save

echo
echo "✅ En ligne — $(git log -1 --pretty='%h %s')"
echo "   Journaux : pm2 logs aidarasa"
