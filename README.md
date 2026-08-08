# AI Darasa 🎓

Plateforme LMS moderne propulsée par l'IA — génération de cours à partir de PDF, DOCX, pages web et vidéos, avec marque blanche multi-tenant, voix off, quiz et certificats.

## Démarrage rapide

```bash
npm install
npm run dev
```

Ouvrez http://localhost:3000 — **l'app fonctionne immédiatement en mode démo** (sans base de données configurée) avec des données d'exemple et une génération IA simulée.

## Mise en ligne

Guide complet pas à pas : **[DEPLOIEMENT.md](DEPLOIEMENT.md)** — Neon (base de données) → GitHub → Vercel → DNS Hostinger pour `aidarasa.com`.

## Comptes, validation et sécurité

Toute inscription crée un compte **en attente**. Personne ne peut se connecter avant validation — la vérification a lieu côté serveur, dans la route de connexion.

| Qui s'inscrit | Qui valide | Ce que le validateur accorde |
|---|---|---|
| Client PRO (organisation) | Super Admin | Les droits : créer/publier des cours, valider les étudiants, marque blanche, clés API, export |
| Étudiant | Admin PRO de son organisation | Les formations auxquelles il aura accès |

L'étudiant s'inscrit avec le **code d'inscription** de son organisation, que l'Admin PRO trouve sur sa page Validations. Le tout premier compte créé sur la plateforme devient automatiquement Super Admin actif.

**Sécurité** : mots de passe en empreintes bcrypt (12 tours, jamais en clair), sessions à jeton opaque stocké haché en SHA-256 avec cookie `httpOnly`/`secure`, verrouillage 15 min après 5 échecs, messages d'erreur non énumérants, clés API chiffrées AES-256-GCM au repos et jamais renvoyées au navigateur, cloisonnement multi-tenant vérifié dans chaque route, et journal d'audit horodaté de toutes les décisions.

## Clés API multi-fournisseurs

Trois moteurs de génération au choix — **Anthropic Claude**, **OpenAI**, **Google Gemini** — plus des emplacements pour ElevenLabs (voix premium), Replicate et kie.ai (images et vidéos premium).

Le Super Admin définit les clés de la plateforme ; chaque Admin PRO peut fournir les siennes, qui priment alors pour son organisation. Ordre de résolution : clé de l'organisation → clé de la plateforme → variable d'environnement du serveur → mode démonstration.

## Configuration production

1. Copiez `.env.example` vers `.env` :
   - **Neon** : créez un projet sur [neon.tech](https://neon.tech), copiez la *connection string pooled* dans `DATABASE_URL`, puis exécutez les migrations Drizzle (`npx drizzle-kit push`) pour créer les tables.
   - **Gemini** : clé gratuite sur [aistudio.google.com](https://aistudio.google.com/apikey).
2. Relancez `npm run dev`.

## Les trois espaces

| Espace | URL | Rôle |
|---|---|---|
| Super Admin | `/admin-super` | Vue globale avec courbes, gestion des clients PRO, **tous les comptes et leurs progressions**, clés API de la plateforme, et accès complet aux outils PRO (création de cours pour n'importe quelle organisation) |
| Admin PRO | `/admin-pro` | Marque blanche, Course Builder IA, éditeur drag & drop, **ses étudiants et leurs progressions**, analytics détaillées, ses propres clés API, export iframe/widget |
| Étudiant | `/student` | Dashboard de progression, lecteur immersif (Focus Mode), quiz temps réel, certificats PDF |

La page `/login` propose un accès démo direct à chaque rôle — le rôle choisi détermine le menu et les droits pour toute la session.

**Aperçu formateur** : le bouton *Prévisualiser* de l'éditeur ouvre `/preview/[courseId]`, qui affiche le cours tel que le verra l'étudiant **sans basculer sur un compte étudiant** — un bandeau permet de revenir à l'éditeur ou au tableau de bord.

## Comptes, progressions et tableaux de bord

Les tableaux de bord sont alimentés par les données réelles, avec des graphiques SVG maison (aucune dépendance) : courbe de croissance des inscriptions, activité des 7 derniers jours, répartition des avancements en anneau, progression par cours et par organisation.

La table des comptes se déplie ligne par ligne pour révéler, **pour chaque cours suivi** : la progression, le score aux quiz, la date de dernière activité et le statut. Le Super Admin voit tous les comptes de toutes les organisations et peut changer les rôles ; l'Admin PRO ne voit que les siens. Création, modification et suppression de comptes sont disponibles des deux côtés.

## Vos propres clés API (BYOK)

Le Super Admin définit les clés de la plateforme (`/admin-super/api-keys`), chaque Admin PRO peut fournir les siennes (`/admin-pro/api-keys`) — elles priment alors pour tous ses cours. Un bouton **Tester la clé** vérifie sa validité en direct et affiche le nombre de modèles accessibles. Fournisseurs pris en charge : Gemini (avec choix du modèle), plus les emplacements optionnels kie.ai et ElevenLabs.

Ordre de priorité : clé de l'organisation → clé de la plateforme → variable `.env` du serveur → mode démonstration.

## Génération guidée : l'IA assemble vos médias

Le Course Builder se déroule en 3 étapes :

1. **Source** — texte, URL, PDF/DOCX ou vidéo.
2. **Vos consignes** — dictez la structure en langage naturel (« Je veux exactement 5 modules, 2 leçons par module, public débutant du BTP, ton concret »). Ces instructions ont la **priorité absolue** sur les règles par défaut du moteur.
3. **Vos images et vidéos** — importez vos visuels ou collez leurs liens, décrivez-les brièvement. L'IA reçoit uniquement le *manifeste* (identifiant + description, jamais les fichiers) et renvoie pour chaque leçon les `media_ids` les plus pertinents : elle **assemble vos médias** au lieu d'en inventer. Les leçons non couvertes reçoivent une illustration générée et une vidéo suggérée.

Tout reste modifiable ensuite dans l'éditeur : chaque bloc image, vidéo ou PDF dispose d'un bouton **Importer** (fichier local), la couverture du cours aussi, et l'historique **Annuler / Rétablir** (Ctrl+Z / Ctrl+Y) couvre toutes les opérations.

## Éditeur : blocs, mise en forme, voix off et habillage

**8 types de blocs** insérables et réorganisables à la souris : titre, texte, image, vidéo, PDF, quiz, code et **HTML/Iframe** (collez une iframe — Genially, Figma, Google Slides — ou écrivez votre propre HTML/CSS/JS, rendu isolé dans un cadre sandbox avec aperçu en direct).

**Mise en forme par bloc** — bouton *Style* sur chaque bloc : gras, italique, souligné, MAJUSCULES, alignement, taille (12→56 px), couleur du texte et couleur de fond.

**Texte enrichi, lettre par lettre** — sur les blocs titre et texte, sélectionnez quelques lettres, un mot ou un paragraphe et stylisez **uniquement cette sélection** : gras, italique, souligné, barré, police (19 familles classées par catégorie), taille (12→64 px), couleur du texte, surlignage, effacement de la mise en forme. Chaque portion garde son propre style ; le HTML produit est nettoyé (aucun script ni iframe ne peut être injecté).

**Voix off neurale** — 14 voix Microsoft Edge-TTS de qualité humaine, gratuites : 8 en français (France, Québec, Suisse, Belgique — voix masculines et féminines, dont les nouvelles voix multilingues) et 6 en anglais (US, UK, Australie). Chaque voix s'écoute d'un clic dans l'éditeur. Le créateur règle le moteur (neural ou navigateur hors ligne), la langue, la vitesse et la hauteur, puis active la lecture **bloc par bloc** (bouton *Voix*). Côté étudiant, un seul bouton haut-parleur : activer ou couper — le bloc lu est surligné. Repli automatique sur la synthèse du navigateur si le serveur est injoignable.

**Habillage de la page** — fond en **dégradé** (15 préréglages + créateur personnalisé : deux couleurs et six directions), **couleur unie** (15 teintes + sélecteur libre) ou **image** avec réglage du voile de lisibilité. Police et couleur de texte du cours entier.

**Sommaire personnalisable** — la colonne de gauche du lecteur se règle indépendamment : couleur de fond, couleur des titres de module, des leçons et de la leçon active, taille du texte (11→22 px), avec aperçu en direct.

## Télécharger un cours en fichier autonome

Bouton **Télécharger le cours** (éditeur) ou **Fichier .html** (page Export) : produit **un seul fichier HTML**, contenant uniquement le cours — pas de dashboard, pas de barre latérale d'administration, **zéro dépendance externe**. Quiz interactifs avec correction et explications, voix off, navigation entre leçons, barre de progression et supports téléchargeables sont embarqués. Ouvrable hors ligne par double-clic, ou déposable sur n'importe quel hébergement.

## Moteur IA

- **Ingestion** ([lib/ai-parsers/ingest.ts](lib/ai-parsers/ingest.ts)) : PDF (pdf-parse), DOCX (mammoth), URL web, vidéos YouTube.
- **Génération** ([lib/ai-parsers/gemini.ts](lib/ai-parsers/gemini.ts)) : Gemini 1.5 Pro structure titre, description, objectifs, modules, leçons, exercices et QCM avec explications (sortie JSON contrainte).
- **Voix off** (`POST /api/ai/tts`) : Edge-TTS gratuit, voix FR (`Denise`) et EN (`Jenny`), sous-titres WebVTT synchronisés générés automatiquement.

## Export & Embed

- **Iframe** : `/embed/[courseId]` (en-têtes `frame-ancestors` configurés dans [next.config.mjs](next.config.mjs)).
- **Web Component** : `GET /api/embed/[courseId]?format=js` → balise `<ai-darasa-course>` avec Shadow DOM.
- La restriction par domaine client s'appuie sur la colonne `organizations.domain`.
- La progression des étudiants embarqués utilise la même base que la plateforme.

## Stack

Next.js 14 (App Router) · Neon (PostgreSQL serverless) · Drizzle ORM · Tailwind CSS · Framer Motion · Shadcn/UI · Lucide · Gemini 1.5 Pro · Edge-TTS · jsPDF

## Structure

```
app/
  (auth)/login, register
  (dashboard)/admin-super, admin-pro (branding, builder, analytics, export), student (player, certificates)
  api/ai/generate-course, api/ai/tts, api/embed/[courseId]
  embed/[courseId]
components/ui, builder, player, animations
lib/db (schema Drizzle + connexion Neon), ai-parsers, course-store, certificate
```

## Dépannage

**Le projet est dans un dossier OneDrive** : la synchronisation corrompt parfois le cache de build (`EINVAL readlink`, `ChunkLoadError`, page blanche). Remède immédiat — arrêtez le serveur, puis :

```bash
rm -rf .next && npm run dev
```

Pour supprimer la cause : clic droit sur le dossier « AI Darasa » → *Toujours conserver sur cet appareil*, ou déplacez le projet hors de OneDrive (par ex. `C:\dev\ai-darasa`). Ne lancez jamais `npm run build` et `npm run dev` simultanément sur ce dossier.

## Mode démo vs production

Le mode démo persiste cours et progression en `localStorage` via [lib/course-store.ts](lib/course-store.ts). En production, les données passent par [lib/course-service.ts](lib/course-service.ts) qui interroge Neon via Drizzle ORM — les types de [lib/types.ts](lib/types.ts) correspondent colonne par colonne au schéma [lib/db/schema.ts](lib/db/schema.ts).
