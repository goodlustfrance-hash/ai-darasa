# Mettre AI Darasa en ligne sur aidarasa.com

Cinq étapes, environ 45 minutes. Vous avez déjà les comptes nécessaires : GitHub, Vercel, Neon, Hostinger.

---

## Étape 1 — Base de données Neon

1. Sur [console.neon.tech](https://console.neon.tech), créez un projet (nom : `aidarasa`, région : **Europe – Frankfurt** pour la conformité RGPD et la latence).
2. Copiez la **Connection string** au format *Pooled connection* — elle ressemble à :
   ```
   postgresql://user:motdepasse@ep-xxx-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require
   ```
3. Collez-la dans votre fichier `.env` local, ligne `DATABASE_URL=`.

Générez ensuite la clé de chiffrement des secrets (elle protège les clés API de vos clients stockées en base) :

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Reportez le résultat dans `.env`, ligne `ENCRYPTION_KEY=`.

⚠️ Conservez cette clé en lieu sûr. La perdre rend illisibles toutes les clés API enregistrées par vos clients.

Créez enfin les tables :

```bash
npm run db:push
```

---

## Étape 2 — Pousser le code sur GitHub

> **Sous PowerShell (Windows), `&&` n'existe pas.** Lancez chaque commande sur sa propre ligne — c'est ce que fait ce guide.

Depuis le dossier du projet :

```bash
git init
```

```bash
git add .
```

```bash
git commit -m "AI Darasa - plateforme LMS"
```

```bash
git branch -M main
```

Créez un dépôt **privé** nommé `ai-darasa` sur [github.com/new](https://github.com/new) — sans README ni .gitignore, le dépôt doit rester vide. Puis reliez-le et envoyez le code :

```bash
git remote add origin https://github.com/VOTRE-COMPTE/ai-darasa.git
```

```bash
git push -u origin main
```

Le fichier `.env` est exclu par `.gitignore` : vos secrets ne partent pas sur GitHub, c'est voulu. Pour le vérifier vous-même à tout moment :

```bash
git ls-files | Select-String "^.env"
```

Seul `.env.example` (le modèle vide) doit apparaître.

---

## Étape 3 — Déployer sur Vercel

1. Sur [vercel.com/new](https://vercel.com/new), importez le dépôt `ai-darasa`. Vercel détecte Next.js automatiquement — ne changez aucun réglage de build.
2. Avant de cliquer **Deploy**, ouvrez **Environment Variables** et ajoutez :

   | Variable | Valeur |
   |---|---|
   | `DATABASE_URL` | la chaîne Neon de l'étape 1 |
   | `ENCRYPTION_KEY` | la clé générée à l'étape 1 |
   | `NEXT_PUBLIC_APP_URL` | `https://aidarasa.com` |
   | `ANTHROPIC_API_KEY` | facultatif (repli serveur) |
   | `GEMINI_API_KEY` | facultatif (repli serveur) |

   Les clés IA sont facultatives ici : chaque organisation peut saisir les siennes depuis l'interface, et elles sont alors chiffrées en base.

3. Cliquez **Deploy**. Vous obtenez une URL en `*.vercel.app` — vérifiez que le site s'ouvre.

---

## Étape 4 — Brancher le domaine aidarasa.com

**Côté Vercel** : projet → **Settings → Domains** → ajoutez `aidarasa.com`, puis `www.aidarasa.com`. Vercel affiche les enregistrements DNS à créer.

**Côté Hostinger** : espace client → **Domaines → aidarasa.com → DNS / Serveurs de noms → Gérer les enregistrements DNS**.

Supprimez les enregistrements `A` et `CNAME` existants sur `@` et `www` (ceux de la page de parking Hostinger), puis créez :

| Type | Nom | Valeur | TTL |
|---|---|---|---|
| `A` | `@` | `76.76.21.21` | 3600 |
| `CNAME` | `www` | `cname.vercel-dns.com` | 3600 |

Utilisez toujours les valeurs exactes affichées par Vercel — elles priment sur ce tableau si elles diffèrent.

La propagation DNS prend de 5 minutes à 2 heures. Vercel émet le certificat HTTPS automatiquement dès qu'il détecte les enregistrements : `https://aidarasa.com` fonctionnera sans configuration supplémentaire.

Ne touchez pas aux serveurs de noms Hostinger si vous y hébergez déjà vos emails — modifier seulement les enregistrements `A` et `CNAME` préserve vos `MX`.

---

## Étape 5 — Créer le compte propriétaire

Ouvrez `https://aidarasa.com/register` et créez votre compte avec le type **Organisation**.

**Le tout premier compte de la plateforme devient automatiquement Super Admin et il est activé immédiatement** — c'est vous. Tous les comptes suivants passeront par la file de validation.

Connectez-vous, puis :

1. **Clés API** — saisissez votre clé Anthropic, OpenAI ou Gemini au niveau plateforme. Elle servira à tous les clients qui n'ont pas les leurs.
2. **Validations** — la page où arrivent les demandes des futurs clients PRO.

---

## Comment fonctionne la validation

```
Inscription client PRO  →  statut EN ATTENTE  →  Super Admin valide + accorde des droits  →  ACTIF
Inscription étudiant    →  statut EN ATTENTE  →  Admin PRO valide + ouvre des formations  →  ACTIF
```

Aucun compte en attente ne peut se connecter : la vérification a lieu côté serveur, dans la route de connexion, pas seulement dans l'interface.

**Ce que le Super Admin accorde à un Admin PRO** (cases à cocher au moment de la validation) : créer/modifier des cours, publier, valider les étudiants, personnaliser la marque blanche, utiliser ses propres clés API, exporter et intégrer.

**Ce que l'Admin PRO accorde à un étudiant** : la liste précise des formations auxquelles il aura accès. Il communique à ses étudiants le **code d'inscription** de son organisation (visible sur sa page Validations) ; les étudiants le saisissent à l'inscription pour que leur demande arrive au bon formateur.

---

## Sécurité mise en place

- **Mots de passe** : jamais stockés en clair, empreintes bcrypt à 12 tours. Minimum 10 caractères avec majuscule, minuscule et chiffre.
- **Sessions** : jeton opaque aléatoire de 32 octets, stocké **haché en SHA-256** — une fuite de la base ne permet pas de rejouer une session. Cookie `httpOnly` + `secure` + `sameSite=lax`, expiration 7 jours, révocable.
- **Anti-bourrage** : compte verrouillé 15 minutes après 5 échecs. Message d'erreur identique pour un email inconnu et un mot de passe faux, afin de ne pas révéler quels comptes existent.
- **Clés API** : chiffrées en AES-256-GCM avant insertion en base. Jamais renvoyées au navigateur — seul un aperçu masqué est exposé. Les appels IA se font uniquement côté serveur.
- **Cloisonnement multi-tenant** : chaque route vérifie que l'Admin PRO agit bien sur sa propre organisation. Un Admin PRO ne peut valider que les étudiants de son organisation, et seulement s'il détient le droit `students:approve`.
- **Journal d'audit** : chaque inscription, connexion, validation, refus et modification de clé est tracée avec l'auteur, la cible et l'adresse IP.
- **Middleware** : redirige vers `/login` toute tentative d'accès au tableau de bord sans session. L'autorisation réelle est revérifiée dans chaque route serveur — le middleware n'est qu'une première barrière.

---

## Ensuite

Chaque `git push` sur `main` redéploie automatiquement. Pour envoyer une modification :

```bash
git add .
```

```bash
git commit -m "Description de la modification"
```

```bash
git push
```

Pour appliquer une évolution du schéma de base :

```bash
npm run db:generate
```

```bash
npm run db:push
```

Pour inspecter les données : `npm run db:studio`, ou la console SQL de Neon.
