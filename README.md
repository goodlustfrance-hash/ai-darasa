# AI Darasa

**Plateforme de formation en ligne en marque blanche, avec génération de cours par intelligence artificielle.**

Un organisme de formation dépose un PDF, une page web ou une vidéo ; la plateforme en tire un cours structuré — modules, leçons, illustrations, quiz corrigés — qu'il retouche dans un éditeur visuel, publie à ses couleurs, et diffuse à ses stagiaires ou exporte vers son propre LMS.

Application Next.js 14 en production sur [aidarasa.com](https://aidarasa.com). Environ 43 000 lignes de TypeScript, 48 routes d'API, 11 tables.

---

## Ce que la plateforme sait faire

**Produire un cours à partir d'une source.** PDF, DOCX, page web, vidéo YouTube ou texte libre. Le formateur dicte ses consignes en français — « cinq modules, deux leçons chacun, public débutant, ton concret » — et elles priment sur les règles par défaut du moteur. Il peut joindre ses propres images et vidéos : le modèle reçoit seulement leur description, jamais les fichiers, et indique où les placer. Il assemble les médias du formateur au lieu d'en inventer.

**Retoucher sans écrire une ligne de code.** Neuf types de blocs déplaçables à la souris : titre, texte, image, vidéo, PDF, diapositives (PowerPoint, Google Slides, Canva…), quiz, code et HTML libre. Mise en forme au bloc et jusqu'à la lettre près ; annuler/rétablir sur toutes les opérations ; fond, polices et sommaire réglables cours par cours.

**Parler.** 68 voix neurales Microsoft Edge-TTS, gratuites, dans cinq langues. Le formateur choisit la voix, la vitesse et la hauteur, puis active la lecture bloc par bloc. L'étudiant n'a qu'un bouton.

**Sortir de la plateforme.** Un cours s'exporte en **fichier HTML autonome** — un seul fichier, aucune dépendance, quiz et voix embarqués, ouvrable hors ligne — ou en **paquet SCORM 1.2**, déposable dans Moodle, 360Learning ou tout LMS du marché. Dans les deux cas l'export porte les couleurs et le logo de l'organisme, et **la voix est fabriquée avant le téléchargement** : elle reste la bonne même sans réseau.

**Se diffuser.** Chaque formation a une adresse lisible — `aidarasa.com/mon-organisme/ma-formation` — indexable par les moteurs, avec balisage `Course`. Intégration en iframe ou en composant web pour un site tiers.

**Cloisonner.** Chaque organisme voit ses formations, ses stagiaires, ses statistiques, et rien d'autre. Marque blanche complète : logo, couleurs, nom.

---

## Démarrer

```bash
npm install && npm run dev
```

L'application tourne sur http://localhost:3000 **sans aucune configuration** : sans `DATABASE_URL`, elle bascule en mode démonstration — données d'exemple, persistance dans le navigateur, génération simulée. Utile pour découvrir l'outil ; à ne jamais confondre avec la production.

Pour un environnement réel, copiez `.env.example` vers `.env` et renseignez au minimum :

| Variable | Rôle |
|---|---|
| `DATABASE_URL` | MySQL. Sans elle, mode démonstration. |
| `ENCRYPTION_KEY` | Chiffre les clés API des clients. **Ne jamais la changer une fois des clés enregistrées** — elles deviendraient toutes illisibles. |
| `NEXT_PUBLIC_APP_URL` | Adresse publique, utilisée par les liens absolus et les exports. |
| `SMTP_*` | Envoi des courriels de validation. Sans eux, aucune inscription ne peut aboutir. |
| `GEMINI_API_KEY` | Moteur de génération par défaut. Une clé gratuite suffit pour commencer. |

Puis créez le schéma :

```bash
npm run db:push
```

> ⚠️ `db:push` compare le schéma et **peut supprimer des colonnes**. Sur une base qui contient déjà des données, appliquez plutôt des `ALTER TABLE` ciblés.

Le **tout premier compte créé devient Super Admin**. C'est le seul amorçage : il n'existe aucun compte par défaut, aucun mot de passe d'usine.

---

## Les trois espaces

| Espace | Adresse | Ce qu'on y fait |
|---|---|---|
| Super Admin | `/admin-super` | Pilotage de la plateforme : clients, abonnements, quotas, clés API, contenu du site public, tous les comptes |
| Admin PRO | `/admin-pro` | Marque blanche, création et publication de formations, stagiaires, statistiques, exports |
| Étudiant | `/student` | Catalogue, lecteur, quiz, certificats |

Aucune inscription n'est active d'emblée. Un organisme est validé par le Super Admin, qui lui accorde ses droits ; un stagiaire est validé par son organisme, qui lui ouvre des formations. La vérification a lieu **côté serveur, dans la route de connexion** — pas dans l'interface.

---

## Sécurité

Ce qui est en place, et vérifiable dans le code :

- Mots de passe en empreintes **bcrypt** à 12 tours, jamais stockés ni journalisés en clair.
- Sessions à **jeton opaque**, conservé haché en SHA-256, posé en cookie `httpOnly` + `secure` + `SameSite`.
- Verrouillage du compte après 5 échecs ; messages d'erreur qui ne révèlent pas l'existence d'un compte.
- Clés API des clients chiffrées **AES-256-GCM** au repos, jamais renvoyées au navigateur — seul un aperçu masqué est exposé.
- **Cloisonnement multi-organisations vérifié route par route** : l'organisation vient toujours de la session, jamais d'un paramètre envoyé par le navigateur.
- Routes de génération réservées aux administrateurs connectés et plafonnées par compte : chaque appel dépense un quota facturé.
- HTML enrichi filtré par liste blanche — ni script, ni iframe, ni gestionnaire d'événement, ni `javascript:`.
- En-têtes HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`.
- Journal d'audit horodaté de toutes les décisions d'administration.

Limites connues et assumées, à lire avant mise en service : **[AUDIT.md](AUDIT.md)**.

---

## Architecture

```
app/
  (auth)/          connexion, inscription
  (dashboard)/     admin-super · admin-pro · student
  [org]/[formation]  fiche publique à l'adresse lisible
  api/             48 routes — auth, courses, admin, ai, public, media
components/
  builder/         éditeur de cours (blocs, styles, texte enrichi)
  player/          lecteur étudiant
  ui/              base shadcn/ui
lib/
  db/              schéma Drizzle + connexion MySQL
  ai/              catalogue de fournisseurs, routeur, repli
  ai-parsers/      ingestion PDF/DOCX/URL/YouTube, génération
  auth/            sessions, rôles, permissions
  course-export.ts · scorm-export.ts · export-audio.ts
deploy/            installation VPS, nginx, script de déploiement
```

**Génération en deux temps, à ne jamais refusionner.** Un cours complet en un seul appel prend une cinquantaine de secondes et dépasse toutes les limites d'exécution usuelles. Le squelette est produit d'abord (`/api/ai/course-outline`, ~9 s), puis chaque leçon séparément (`/api/ai/course-lesson`, ~15 s), avec une concurrence de 2 — au-delà, le quota gratuit de Gemini répond 429.

**Seize fournisseurs d'IA** sont câblés — Anthropic, OpenAI, Gemini, Mistral, Groq, DeepSeek, OpenRouter, Perplexity pour le texte ; Replicate, Stability, kie.ai pour l'image ; ElevenLabs, HeyGen, Synthesia, Runway, Pika pour la voix et la vidéo. Résolution en cascade : clé de l'organisation → clé de la plateforme → variable d'environnement → mode démonstration. Chaque clé se teste d'un clic.

---

## Déploiement

**Paiements Stripe :** abonnements récurrents AI Darasa, licences à vie et achats de
formations encaissés par AI Darasa, avec le prix intégral transféré à l'organisme, sans
commission AI Darasa. Les frais Stripe restent applicables. Configuration, migrations MySQL et recette :
[deploy/STRIPE.md](deploy/STRIPE.md). Les paiements externes restent disponibles.

Cible actuelle : **VPS Ubuntu + nginx + MySQL**, pas de plateforme serverless — la génération d'un cours dépasse les délais imposés par ces dernières.

```bash
bash deploy/installer.sh     # première installation
bash deploy/deployer.sh      # mise à jour
bash deploy/diagnostic.sh    # état des lieux
```

Configuration nginx fournie : [deploy/nginx-aidarasa.conf](deploy/nginx-aidarasa.conf). Marche à suivre détaillée : **[DEPLOIEMENT.md](DEPLOIEMENT.md)**.

Deux réglages nginx ne sont pas décoratifs :

- `proxy_read_timeout 300s` — sans lui, la génération d'un cours est coupée à 60 s.
- `proxy_buffer_size 16k` — au-delà de sa mémoire tampon, nginx ne tronque pas un en-tête trop long : il jette la réponse entière et renvoie 502.

---

## Développement

```bash
npm run dev        # serveur de développement
npm run build      # construction de production
npm run lint       # ESLint
npx tsc --noEmit   # vérification des types
npm run db:studio  # explorateur de base
```

**Le dépôt vit dans un dossier OneDrive.** La synchronisation corrompt régulièrement le cache de construction (`EINVAL readlink`, `ChunkLoadError`, page blanche). Ne lancez **jamais** `npm run build` pendant que `npm run dev` tourne. En cas de corruption : arrêtez les processus Node, supprimez `.next`, relancez. Pour supprimer la cause, sortez le projet de OneDrive.

Autres pièges consignés dans le code : `msedge-tts` en v2 ou plus (la v1.3 échoue depuis un changement côté Microsoft) ; `pdf-parse` s'importe par `pdf-parse/lib/pdf-parse.js` ; ne jamais importer `lib/ai-parsers/ingest.ts` côté navigateur.

---

## Pile technique

Next.js 14 (App Router) · React 18 · TypeScript · Tailwind CSS · shadcn/ui · Framer Motion · Drizzle ORM · MySQL · bcryptjs · Edge-TTS · jsPDF · JSZip

---

## Licence

Logiciel propriétaire. © 2026 Software4u LLC (Wyoming, États-Unis). Tous droits
réservés — voir [LICENSE](LICENSE).

Contact : contact@software4u.cloud
