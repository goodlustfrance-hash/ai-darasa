# Audit — sécurité, référencement, état de mise en production

Audit mené le **17 août 2026** sur le dépôt et sur la production `aidarasa.com`.
Chaque constat ci-dessous a été **vérifié par une mesure**, pas déduit de la lecture du code. Les commandes employées sont indiquées pour que l'acheteur ou son prestataire puisse les rejouer.

Périmètre : 48 routes d'API, ~43 000 lignes de TypeScript, 11 tables, configuration nginx et dépendances de production.

---

## 1. Ce qui a été trouvé, et corrigé

### 1.1 — Génération d'IA ouverte aux inconnus · **critique** · corrigé

`POST /api/ai/course-outline` et `/api/ai/course-lesson` répondaient sans aucune authentification.

Vérification, sans le moindre cookie de session :

```
POST https://www.aidarasa.com/api/ai/course-outline
-> HTTP 200 — 1 660 octets — 35,5 s — cours complet généré
```

Le repli était logique, et c'est ce qui le rendait dangereux : sans session, `contexteDeGeneration()` renvoie `orgId: null`, ce qui désigne **les clés de la plateforme**. Ce chemin existait pour le Super Admin ; il servait aussi le premier venu.

Conséquence directe : une boucle automatisée épuisait le quota Gemini, et la génération tombait **pour tous les clients payants** — sans qu'aucune alerte se déclenche, puisque du point de vue du serveur tout fonctionnait.

**Correction** (`lib/ai-parsers/garde-generation.ts`) : session d'administrateur exigée, plafond de 120 générations par heure et par compte, refus renvoyés en 401 et 429 plutôt qu'en 500 — l'interface invitait à réessayer, ce qui aggravait le dépassement. La garde s'exécute **avant l'ingestion**, qui va chercher elle-même l'URL fournie : la laisser ouverte revenait à prêter le serveur.

Vérifié après correction : `-> HTTP 401 {"error":"Non authentifié"}`.

### 1.2 — Optimiseur d'images ouvert à tout Internet · **élevé** · corrigé

`next.config.mjs` déclarait `remotePatterns: [{ hostname: "**" }]`, alors que **`next/image` n'est importé nulle part** dans le projet.

```
GET https://aidarasa.com/_next/image?url=https://images.unsplash.com/...
-> HTTP 200
```

Le serveur téléchargeait puis ré-encodait une image hébergée ailleurs, à la demande d'un anonyme : un optimiseur d'images gratuit pour n'importe qui, payé en processeur et en bande passante. C'est exactement l'avis GHSA visant `remotePatterns` sur les installations auto-hébergées.

**Correction** : optimiseur désactivé, liste d'hôtes vidée. Vérifié : `-> HTTP 404`.

### 1.3 — Synthèse vocale sans limite de débit · **moyen** · corrigé

`/api/ai/tts` doit rester publique : les cours exportés l'appellent depuis un LMS, un autre domaine, parfois depuis `file://`. Mais chaque appel mobilise une vingtaine de secondes de synthèse — quelques milliers d'appels suffisaient à immobiliser le service.

**Correction** : plafond de 600 appels par heure et par adresse. Large à dessein : le lecteur découpe une leçon en morceaux courts, et une classe entière peut sortir par une seule adresse.

### 1.4 — Voix off muette sur les longs paragraphes · **moyen** · corrigé

La route de synthèse renvoyait les sous-titres dans un en-tête HTTP plafonné à 30 000 caractères. nginx refuse une réponse dont les en-têtes dépassent sa mémoire tampon (4 à 8 ko) : il ne tronque pas, il jette la réponse **entière, audio compris**, et répond 502.

Mesure croisée, à longueur de texte inversée :

| Texte | Poids de l'en-tête | Résultat |
|---|---|---|
| 1 600 signes **accentués** | 9 489 octets | **502** |
| 2 400 signes sans accent | 3 222 octets | **200** |

Le texte le plus court échouait : la cause n'était pas la longueur, mais le poids de l'en-tête — un accent pèse trois octets une fois encodé.

**Correction** : les sous-titres se déduisent du texte, ils ne voyagent plus (`lib/vtt.ts`). Après correction, au plafond de 4 900 signes : `HTTP 200 — 1 870 416 octets d'audio — en-têtes 767 octets`.

### 1.5 — Version de Next périmée · corrigé

`14.2.18` → `14.2.35` (correctifs de sécurité, sans rupture d'API).

---

## 2. Ce qui a été vérifié et jugé sain

| Contrôle | Constat |
|---|---|
| Secrets versionnés | Aucun. `.env` ignoré, seul `.env.example` est suivi. |
| Mots de passe | bcrypt, 12 tours. Jamais en clair, jamais journalisés. |
| Sessions | Jeton opaque, stocké **haché SHA-256**, cookie `httpOnly` + `secure` + `SameSite=lax`. |
| Force brute | Verrouillage après 5 échecs ; messages non énumérants. |
| Clés API clients | Chiffrées AES-256-GCM au repos, jamais renvoyées au navigateur. |
| **Cloisonnement multi-organisations** | Vérifié route par route. L'organisation vient **toujours** de la session, jamais d'un paramètre du navigateur. Un Admin PRO ne peut ni lire ni modifier une ressource d'une autre organisation. |
| Injection SQL | Drizzle ORM, requêtes paramétrées. Aucune concaténation de requête. |
| XSS | Liste blanche stricte de balises et de propriétés CSS ; `javascript:` retiré des liens ; ni script, ni iframe, ni gestionnaire d'événement. |
| Routes d'administration | `requireSuperAdmin` / `requireProAdmin` sur chacune. |
| En-têtes HTTP | HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` — vérifiés en production. |
| Journal d'audit | Décisions d'administration horodatées et attribuées. |

---

## 3. Ce qui reste à décider — points ouverts

Ces points ne sont pas des défauts à corriger d'urgence, mais des arbitrages à assumer devant un acheteur.

**Absence de politique de sécurité du contenu (CSP).** Le site n'envoie pas de `Content-Security-Policy` globale. C'est une défense en profondeur : elle limiterait les dégâts d'une injection qui passerait le filtre existant. La poser demande de recenser les sources autorisées (YouTube, Vimeo, visionneuse Microsoft, Canva) — quelques heures, sans risque fonctionnel si l'on commence en mode `Report-Only`.

**Fichiers accessibles par leur seule adresse.** `/api/media/<uuid>` sert un fichier sans vérifier de session. C'est délibéré : ces adresses apparaissent dans les cours partagés et les exports. L'identifiant est un UUID v4, non devinable. Le modèle est celui d'un lien secret — acceptable pour des supports pédagogiques, **inadéquat pour des documents confidentiels**. À dire clairement aux clients.

**Formations dépubliées accessibles par leur lien.** Choix produit assumé — montrer une formation à un client avant publication — et correctement traité côté référencement : ces pages sont en `noindex`.

**Dépendances signalées, non corrigées, et pourquoi.**

| Paquet | Gravité | Décision |
|---|---|---|
| `jspdf` 2.5 | critique | Les avis visent `.html()` et le chargement de fichiers. **Aucun n'est utilisé ici** : seules les primitives `text`, `rect`, `line`, `addImage` le sont, côté navigateur, sur les données de l'utilisateur lui-même. Passer en v4 est une rupture d'API qui risquerait les certificats à la veille d'une mise en vente. **À planifier, avec une vérification visuelle des certificats.** |
| `dompurify` | moyen | Tiré par `jspdf`, jamais sollicité faute d'appel à `.html()`. Disparaît avec la migration ci-dessus. |
| `postcss`, `nanoid` | élevé | Dépendances de **construction**, tirées par Next. Elles ne s'exécutent pas au moment de servir une requête. Corrigées par Next 16, migration majeure à planifier hors urgence. |

**Limitation de débit en mémoire.** Le compteur vit dans le processus. Correct sur un VPS mono-instance — la cible actuelle. À déplacer vers Redis le jour où l'application tournera sur plusieurs instances.

**Pas de double authentification, pas de mot de passe oublié.** Un acheteur les demandera. Ce sont des ajouts, pas des correctifs.

---

## 4. Référencement

### En place et vérifié en production

- `robots.txt` cohérent, espaces d'administration exclus.
- `sitemap.xml` — 13 adresses, dont les formations publiées à leur adresse lisible.
- Titres, descriptions et `canonical` corrects sur les pages principales ; un seul `h1` par page.
- Adresses lisibles `aidarasa.com/organisme/formation`, avec redirection 308 depuis les anciennes.
- Balisage `Organization`, `WebSite` et `Course`.
- Propriété du site validée auprès de Google Search Console.

### Corrigé dans cet audit

**La fiche de formation ne présentait aucun texte.** Son corps est monté par le navigateur : un robot qui n'exécute pas le script — ou qui l'exécute des jours plus tard, ce que Google fait pour le rendu différé — ne voyait rien.

```
Avant : 17 205 octets — 0 balise h1
Après :  19 169 octets — 1 balise h1, description et objectifs présents dans le HTML servi
```

Un en-tête rendu par le serveur rétablit intitulé, organisme, description et objectifs dès la première réponse. C'est un palliatif ciblé, pas le rendu serveur complet de la fiche.

**`www` et le nom nu répondaient tous les deux 200**, sans redirection : pour un moteur, deux sites au contenu identique, dont l'autorité se partage.

Corrigé **et actif en production** depuis le 17 août 2026 — la redirection a dû être posée sur le port 443, et non sur le 80 : Certbot y installe lui-même un renvoi vers `https://$host`, si bien que `http://www` aboutissait à `https://www`, le site et non le nom nu.

```
https://www.aidarasa.com   -> 301  Location: https://aidarasa.com/
chaîne complète            -> 1 saut, arrivée en 200
https://aidarasa.com/      -> 200, aucune redirection (pas de boucle)
/formations                -> Location: https://aidarasa.com/formations
```

Le chemin est conservé et le nom nu ne renvoie nulle part : les trois conditions d'une redirection saine.

### Ce qui reste

**Le catalogue `/formations` est rendu par le navigateur.** Le HTML servi ne contient que des squelettes de chargement : aucun intitulé de formation n'y figure. C'est le principal frein restant, et le chantier est réel — il faut charger les données côté serveur et les passer au composant en propriétés initiales.

**Une seule langue indexable.** L'interface existe en cinq langues, mais elles partagent la même adresse : sans URL distinctes ni `hreflang`, seul le français peut être référencé. Un marché entier reste inaccessible aux moteurs.

**Pas d'image de partage dédiée.** Le logo (1056 × 576) sert d'illustration sur les réseaux sociaux ; le format attendu est 1200 × 630.

**Pages légales incomplètes.** `/about`, `/terms` et `/privacy` contiennent encore le texte de remplissage. En France, des mentions légales sans éditeur ni hébergeur nommés sont juridiquement incomplètes — et c'est la première chose qu'un acheteur prudent regardera.

---

## 5. Avant de mettre en vente — par ordre de priorité

**À faire absolument**

1. **Déployer** (`deploy/deployer.sh`) — les correctifs de sécurité ne protègent rien tant qu'ils dorment dans le dépôt.
2. ~~Appliquer la redirection `www`~~ — **fait le 17 août 2026**, vérifié depuis l'extérieur. Le certificat couvrait déjà les deux noms, il n'a pas eu à être réémis.
3. **Rédiger les mentions légales, les CGU et la politique de confidentialité.** Obligation légale, et signal de sérieux.
4. **Révoquer les clés API exposées** — notamment la clé 21st.dev apparue en clair dans une commande.
5. **Vérifier que Software4u LLC détient bien les droits.** La licence la
   désigne désormais comme titulaire. Encore faut-il que ce soit exact : aux
   États-Unis, une œuvre appartient par défaut à son auteur, et un membre de
   LLC n'est pas automatiquement un salarié. Si le code a été écrit à titre
   personnel, une cession écrite vers la LLC est nécessaire — sans elle, la
   société vendrait des droits qu'elle ne détient pas. C'est le premier
   document que réclamera le conseil de l'acheteur.

**Fortement recommandé**

6. Restreindre l'accès MySQL à l'adresse du VPS plutôt qu'à `@%`, et changer le mot de passe de la base.
7. Demander l'indexation des pages principales dans Search Console, et resoumettre le sitemap.
8. Ajouter le mot de passe oublié et la double authentification.
9. Poser une CSP en `Report-Only`, l'observer une semaine, puis l'activer.
10. Migrer `jspdf` en v4, avec vérification visuelle des certificats.

**Pour la valeur de revente**

11. Rendre le catalogue côté serveur.
12. Sauvegarde automatique de la base, avec **restauration testée** — une sauvegarde jamais restaurée n'est pas une sauvegarde.
13. Supervision : disponibilité, erreurs, consommation des quotas d'IA.
14. Quelques tests automatisés sur les chemins critiques — connexion, cloisonnement, génération. Leur absence est le point faible le plus visible pour un acheteur technique.

---

## 6. Comment rejouer cet audit

```bash
npm audit --omit=dev                                    # dépendances
npx tsc --noEmit && npm run build                       # types et construction
curl -s -D - -o /dev/null https://aidarasa.com/         # en-têtes de sécurité
curl -X POST https://aidarasa.com/api/ai/course-outline \
  -H "Content-Type: application/json" \
  -d '{"kind":"text","text":"..."}'                     # doit répondre 401
curl -s -o /dev/null -w "%{http_code}\n" \
  "https://aidarasa.com/_next/image?url=https%3A%2F%2Fexample.com%2Fa.jpg&w=64&q=75"   # doit répondre 404
```

Les routes sans contrôle d'accès se recensent ainsi :

```bash
for f in $(find app/api -name route.ts); do
  grep -qE "getCurrentUser|require(SuperAdmin|ProAdmin|User)" "$f" || echo "$f"
done
```

Les routes qui ressortent doivent **toutes** être publiques par intention : authentification, contenu public, médias, partage, intégration.
