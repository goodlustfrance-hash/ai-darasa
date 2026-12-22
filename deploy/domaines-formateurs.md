# Sous-domaines des organismes AI Darasa

Chaque organisme actif de `/api/public/organizations` dispose d'un nom public stable.
Les formations partagent ce nom et gardent leur propre chemin. Le dernier segment
des invitations est le code révocable. La redirection vers le domaine principal
permet de réutiliser la session de l'apprenant.

## Installation sur le VPS

1. Vérifier les noms déjà utilisés dans la zone DNS et dans Nginx.
   Réserver tout nouveau service dans `lib/slug.ts` et `deploy/domaines-formateurs.py`.
   Conserver les entrées et les serveurs virtuels existants, y compris Level Up.
2. Vérifier que le VPS utilise toujours `191.215.40.128`, que Nginx charge
   `/etc/nginx/sites-enabled/*`, que cron et le renouvellement Certbot sont
   actifs et qu'un compte Let's Encrypt de production est déjà configuré.
3. Installer le script contrôlé avec `python3 -I deploy/domaines-formateurs.py --install`
   en administrateur. Le serveur générique refuse les connexions TLS sans
   certificat dédié. Les noms exacts configurés dans Nginx restent prioritaires.
4. Ajouter l'enregistrement A `*` vers le VPS sans modifier les autres entrées.
   Vérifier la résolution publique et celle du VPS. Le service passe toutes les
   deux minutes. Une erreur DNS ou d'émission déclenche une attente de quinze
   minutes. Les limites de délivrance de Let's Encrypt restent applicables.
5. Vérifier `journalctl -t aidarasa-domaines` et `/var/lib/aidarasa-domaines/actifs`.
   Compiler sous le compte darasa puis recharger le processus PM2 aidarasa.
   Les ajouts suivants n'exigent aucune recompilation.

## Contrôles et arrêt

- Tester le catalogue, une fiche et une invitation depuis Export. Le certificat
  doit correspondre au sous-domaine avant chaque redirection.
- Le script vérifie les domaines actifs toutes les heures. Les domaines retirés
  de la liste ne sont plus proposés. Les fichiers Nginx et certificats sont
  conservés pour éviter de supprimer un service ou de casser des liens existants.
- Pour suspendre les nouvelles émissions, déplacer le fichier
  `/etc/cron.d/aidarasa-domaines` hors de ce répertoire et attendre la fin du
  traitement courant. Pour revenir aux domaines manuels, déplacer ensuite le
  fichier `actifs` hors de son répertoire. Le site reprend la liste
  `NEXT_PUBLIC_DOMAINES_FORMATEURS`. Conserver le DNS et le renouvellement des
  certificats tant que des liens déjà envoyés en dépendent.
