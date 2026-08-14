// ============================================================
// AI Darasa — configuration PM2
//
// PM2 est le gardien du processus : il relance le serveur s'il tombe,
// le redémarre au reboot de la machine, et conserve les journaux.
//
// On lance le binaire Next directement plutôt que `npm start` :
// npm engendre un processus enfant, si bien que PM2 surveille npm et non
// le serveur. Un `pm2 reload` ne redémarrerait alors pas vraiment Next,
// et un plantage passerait inaperçu.
//
//   pm2 start ecosystem.config.js      démarrer
//   pm2 reload aidarasa                recharger après un déploiement
//   pm2 logs aidarasa                  suivre les journaux
//   pm2 monit                          mémoire et processeur en direct
// ============================================================

module.exports = {
  apps: [
    {
      name: "aidarasa",
      cwd: "/var/www/aidarasa",
      script: "node_modules/next/dist/bin/next",
      args: "start -p 3000",

      // Un seul processus. Next.js tient largement la charge d'une
      // plateforme de formation sur un VPS ; passer en `cluster` avec
      // plusieurs instances se fait plus tard, sans rien changer d'autre.
      instances: 1,
      exec_mode: "fork",

      // Les variables secrètes ne sont PAS ici — ce fichier est versionné.
      // Next.js lit le fichier `.env` du dossier au démarrage : c'est là que
      // vivent DATABASE_URL, ENCRYPTION_KEY et le reste, sur le serveur
      // uniquement.
      env: {
        NODE_ENV: "production",
        PORT: "3000",
      },

      autorestart: true,
      // Une fuite mémoire ne doit pas emporter la machine : au-delà d'un Go,
      // le processus est relancé proprement.
      max_memory_restart: "1G",
      // Un redémarrage en boucle est un symptôme, pas une solution : au bout
      // de 10 essais rapprochés, PM2 s'arrête et laisse la trace dans les logs.
      max_restarts: 10,
      min_uptime: "20s",

      error_file: "/var/log/aidarasa/erreur.log",
      out_file: "/var/log/aidarasa/sortie.log",
      merge_logs: true,
      log_date_format: "YYYY-MM-DD HH:mm:ss Z",
    },
  ],
};
