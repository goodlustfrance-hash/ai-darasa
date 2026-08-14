# Mettre AI Darasa en ligne sur un VPS Hostinger

Neuf étapes, environ une heure la première fois. Ensuite, une mise en ligne
tient en une commande.

**Système visé :** Ubuntu 22.04 ou 24.04, l'image proposée par défaut à la
commande d'un VPS Hostinger. Toutes les commandes ci-dessous se lancent
**sur le VPS**, pas sur votre ordinateur, sauf mention contraire.

> **Pourquoi un VPS et pas l'hébergement mutualisé.** Le mutualisé Hostinger
> sert des fichiers PHP derrière LiteSpeed ; il ne peut pas faire tourner un
> processus Node.js permanent, dont cette application a besoin. Ce n'est pas
> un réglage à activer.

---

## Voie express — trois commandes

Les étapes 2 à 7 sont regroupées dans un script relançable sans risque, qui
vérifie chaque point avant d'agir et s'arrête aux deux seuls moments où il ne
peut pas décider à votre place : vos identifiants GitHub, et vos secrets.

Faites d'abord l'**étape 1** ci-dessous — se connecter au VPS et y créer
l'utilisateur `darasa` — puis, **connecté en tant que `darasa` sur le VPS** :

```bash
sudo mkdir -p /var/www && sudo chown darasa:darasa /var/www
```

Le dépôt est privé : il faut d'abord donner à la machine le droit de le lire.
C'est l'objet de l'**étape 4** — comptez deux minutes. Puis :

```bash
git clone git@github.com:goodlustfrance-hash/ai-darasa.git /var/www/aidarasa
```

```bash
sudo bash /var/www/aidarasa/deploy/installer.sh
```

Le script s'interrompt en vous demandant de remplir `.env`. Faites-le, puis
relancez exactement la même commande — il reprend où il en était :

```bash
sudo bash /var/www/aidarasa/deploy/installer.sh
```

Il vous rend la main sur l'étape 8 (DNS et certificat HTTPS), qui exige que le
domaine pointe déjà sur la machine.

Le détail de chaque étape reste ci-dessous : lisez-le si le script s'arrête,
ou si vous préférez comprendre ce qui se passe avant de le lancer.

---

## Étape 1 — Se connecter et créer un utilisateur de travail

### 1a. Trouver l'adresse du VPS

Dans **hPanel** (l'espace client Hostinger) → **VPS** → votre serveur. La page
d'aperçu affiche l'**adresse IP**, quatre nombres séparés par des points. Si
vous n'avez plus le mot de passe `root`, la section **Accès SSH** de la même
page permet d'en définir un nouveau.

### 1b. Ouvrir une session sur le VPS

Deux façons, au choix — le résultat est identique :

**Depuis votre PC.** Ouvrez **PowerShell** (touche Windows, tapez
`powershell`) et lancez, en remplaçant par votre IP :

```bash
ssh root@VOTRE_IP
```

À la toute première connexion, une question sur l'empreinte du serveur
apparaît : répondez `yes`. Le mot de passe se tape ensuite **à l'aveugle** —
aucun caractère, aucune étoile ne s'affiche pendant la frappe. C'est normal,
tapez et validez.

**Ou sans rien installer.** hPanel → VPS → bouton **Terminal du navigateur** :
la même invite de commande s'ouvre dans un onglet, déjà connectée.

Vous savez que vous êtes sur le VPS quand l'invite affiche
`root@srv1234:~#` — un nom de machine qui n'est pas le vôtre.

### 1c. Créer l'utilisateur

**Toutes les commandes qui suivent, dans ce guide, se tapent dans cette
fenêtre-là** — celle connectée au VPS. Plus rien ne se passe sur votre PC
avant la mise en ligne des modifications.

Travailler en permanence en `root` fait qu'une faute de frappe devient une
panne : une commande mal placée peut effacer le système entier sans rien
demander. On se crée donc un compte de travail :

```bash
adduser darasa
```

La commande demande un **mot de passe, deux fois** — invisible à la frappe,
là encore. Notez-le : c'est lui que `sudo` réclamera à chaque commande
d'administration. Viennent ensuite quelques questions (nom complet, numéro de
téléphone…) : **laissez tout vide en appuyant sur Entrée**, elles ne servent à
rien ici. Terminez par `Y`.

On lui donne le droit d'administrer la machine :

```bash
usermod -aG sudo darasa
```

Ouvrez le pare-feu. L'ordre compte : sans la règle SSH posée **avant**
l'activation, vous vous fermez la porte de votre propre serveur.

```bash
ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443/tcp && ufw --force enable
```

Les ports sont désignés par leur numéro et non par le profil `Nginx Full` :
ce profil n'existe qu'une fois Nginx installé, ce qui n'est pas encore le cas
à ce stade. Une commande qui échoue ici empêcherait l'activation du pare-feu.

Contrôlez le résultat — vous devez lire `Status: active` et trois règles :

```bash
ufw status
```

### 1d. Repasser sur le nouveau compte

```bash
exit
```

```bash
ssh darasa@VOTRE_IP
```

L'invite affiche maintenant `darasa@srv1234:~$` — le `$` au lieu du `#`
signale que vous n'êtes plus root. C'est ici que commence la voie express.

> **Si vous passez par le terminal du navigateur**, qui vous reconnecte
> toujours en `root`, basculez plutôt avec :
>
> ```bash
> su - darasa
> ```

---

## Étape 2 — Mémoire d'appoint

La compilation de l'application est l'opération la plus gourmande de toute sa
vie : elle réclame environ 1,5 Go. Sur un VPS à 1 ou 2 Go de RAM, elle
s'interrompt sans explication claire (`Killed`, ou un build qui s'arrête net).
Un fichier d'échange règle la question une fois pour toutes :

```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
```

Pour qu'il survive à un redémarrage :

```bash
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

Vérification — la ligne `Swap:` doit afficher 2 Go :

```bash
free -h
```

Si votre VPS a 4 Go de RAM ou plus, cette étape reste utile mais n'est plus
indispensable.

---

## Étape 3 — Installer Node.js, Nginx et PM2

Next.js 14 se contente de Node 18.17, mais deux dépendances du projet —
`openai` et `@supabase/*` — déclarent exiger Node 22. Sur une version
inférieure, npm se contente d'un avertissement et la compilation aboutit :
la panne n'apparaîtrait qu'à l'exécution, sur une fonctionnalité précise.
On installe donc la 22, maintenue à long terme :

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
```

```bash
sudo apt-get install -y nodejs git nginx
```

```bash
sudo npm install -g pm2
```

Contrôle rapide — vous devez lire `v22.x` :

```bash
node -v
```

---

## Étape 4 — Récupérer le code

```bash
sudo mkdir -p /var/www && sudo chown darasa:darasa /var/www
```

### 4a. Donner à la machine le droit de lire le dépôt

Le dépôt est privé. Deux méthodes existent ; celle-ci est la bonne pour un
serveur.

Une **clé de déploiement** est une clé dont la moitié secrète est générée sur
le VPS et n'en sort jamais. Vous ne collez sur GitHub que la moitié publique,
qui ne permet rien à elle seule. Elle est **limitée à ce seul dépôt** et
**en lecture seule** — un jeton d'accès personnel, lui, ouvre l'ensemble de
votre compte, et il faudrait le ressaisir à chaque déploiement.

Si vous vous connectez à GitHub via Google, vous n'avez de toute façon pas de
mot de passe à donner à git : c'est le chemin à prendre.

Générez la clé sur le VPS, en tant que `darasa` :

```bash
ssh-keygen -t ed25519 -C "vps-aidarasa" -f ~/.ssh/id_ed25519 -N ""
```

Affichez la moitié **publique** — une seule ligne commençant par `ssh-ed25519` :

```bash
cat ~/.ssh/id_ed25519.pub
```

Copiez cette ligne entière. Sur GitHub : dépôt **ai-darasa** → **Settings** →
**Deploy keys** → **Add deploy key**. Collez-la, titre « VPS Hostinger », et
**laissez « Allow write access » décoché** — le serveur n'a aucune raison
d'écrire dans votre dépôt.

> ⚠️ Ne copiez jamais `id_ed25519` (sans `.pub`) : c'est la moitié secrète,
> elle doit rester sur la machine.

### 4b. Récupérer le code

```bash
git clone git@github.com:VOTRE-COMPTE/ai-darasa.git /var/www/aidarasa
```

À la première connexion, git demande de confirmer l'empreinte de github.com :
répondez `yes`. Aucun identifiant ne sera demandé, ni maintenant ni plus tard.

Créez le dossier des journaux :

```bash
sudo mkdir -p /var/log/aidarasa && sudo chown darasa:darasa /var/log/aidarasa
```

---

## Étape 5 — Les variables d'environnement

C'est le seul fichier qui ne vient pas de GitHub, et c'est voulu : il contient
vos secrets.

> **Deux machines à partir d'ici.** Les commandes de ce guide se tapent sur le
> VPS, sauf celle du transfert ci-dessous. L'invite en début de ligne dit où
> vous êtes : `PS C:\Users\...>` c'est votre PC, `darasa@srv1234:~$` c'est le
> VPS. Un outil comme `sed`, `nano` ou `pm2` lancé sur le PC répondra
> « n'est pas reconnu » — c'est le signe que vous êtes dans la mauvaise
> fenêtre.

### 5a. Transférer le fichier existant (le plus simple)

Si votre `.env` de développement est déjà rempli, envoyez-le tel quel plutôt
que de le retaper : une chaîne de connexion recopiée à la main se trompe d'un
caractère une fois sur deux.

**Sur votre PC**, dans PowerShell :

```bash
scp "C:\chemin\vers\AI Darasa\.env" darasa@VOTRE_IP:/var/www/aidarasa/.env
```

**Puis sur le VPS**, corrigez l'unique ligne qui diffère entre les deux
environnements — l'URL publique, qui vaut `localhost` en développement :

```bash
sed -i 's#^NEXT_PUBLIC_APP_URL=.*#NEXT_PUBLIC_APP_URL=https://aidarasa.com#' /var/www/aidarasa/.env
```

```bash
grep NEXT_PUBLIC_APP_URL /var/www/aidarasa/.env
```

Passez alors à l'étape 6.

### 5b. Ou le remplir à la main

```bash
cd /var/www/aidarasa && cp .env.example .env && nano .env
```

Remplissez au minimum :

| Variable | Valeur |
|---|---|
| `DATABASE_URL` | `mysql://utilisateur:motdepasse@hote:3306/base` |
| `ENCRYPTION_KEY` | **la clé que vous utilisez déjà**, telle quelle |
| `NEXT_PUBLIC_APP_URL` | `https://aidarasa.com` |
| `SMTP_HOST` / `SMTP_USER` / `SMTP_PASS` | votre messagerie sortante |

⚠️ **`ENCRYPTION_KEY` doit être recopiée à l'identique depuis votre `.env`
actuel.** Elle déchiffre les clés API que vos clients ont enregistrées ;
en générer une nouvelle les rendrait toutes illisibles.

`Ctrl+O`, `Entrée`, `Ctrl+X` pour enregistrer et sortir de nano.

**Si votre base MySQL est hébergée ailleurs** (mutualisé Hostinger, base
distante), pensez à autoriser l'adresse IP du VPS dans la liste des hôtes
distants, côté hPanel → Bases de données → MySQL distant. Sans cela la
connexion est refusée alors que tout le reste fonctionne.

---

## Étape 6 — Compiler et démarrer

```bash
cd /var/www/aidarasa && npm ci && npm run build
```

Comptez deux à cinq minutes. Puis :

```bash
pm2 start ecosystem.config.js
```

```bash
pm2 save && pm2 startup
```

La dernière commande affiche **une ligne à copier-coller telle quelle** :
elle inscrit PM2 au démarrage du système, pour que le site remonte seul après
un redémarrage du VPS.

Vérifiez que le serveur répond en local avant d'aller plus loin :

```bash
curl -I http://127.0.0.1:3000
```

Une réponse `HTTP/1.1 200 OK` signifie que l'application tourne. Si rien ne
vient : `pm2 logs aidarasa`.

---

## Étape 7 — Nginx en façade

Le fichier est fourni dans le dépôt :

```bash
sudo cp /var/www/aidarasa/deploy/nginx-aidarasa.conf /etc/nginx/sites-available/aidarasa
```

```bash
sudo ln -sf /etc/nginx/sites-available/aidarasa /etc/nginx/sites-enabled/aidarasa && sudo rm -f /etc/nginx/sites-enabled/default
```

```bash
sudo nginx -t && sudo systemctl reload nginx
```

`nginx -t` valide la syntaxe **avant** de recharger : c'est ce qui évite de
couper le site sur une accolade oubliée.

Ce fichier fait deux choses que le réglage par défaut ne fait pas : il porte
le délai d'attente à 300 secondes — c'est précisément la limite de 60 s que
nous voulions quitter — et il transmet l'adresse IP réelle du visiteur, dont
le journal d'audit a besoin.

---

## Étape 8 — Le domaine et le certificat HTTPS

**DNS, chez Hostinger** : espace client → Domaines → `aidarasa.com` → DNS.
Remplacez les enregistrements existants sur `@` et `www` (ceux de Vercel ou de
la page de parking) par :

| Type | Nom | Valeur | TTL |
|---|---|---|---|
| `A` | `@` | l'IP de votre VPS | 3600 |
| `A` | `www` | l'IP de votre VPS | 3600 |

Ne touchez pas aux enregistrements `MX` : ce sont vos emails.

Attendez que le domaine pointe bien sur le VPS — la propagation prend de
5 minutes à 2 heures. Vérifiez depuis le VPS :

```bash
dig +short aidarasa.com
```

Quand l'IP affichée est celle du VPS, demandez le certificat :

```bash
sudo apt-get install -y certbot python3-certbot-nginx
```

```bash
sudo certbot --nginx -d aidarasa.com -d www.aidarasa.com
```

Certbot pose deux questions (votre email, l'acceptation des conditions), écrit
lui-même le bloc HTTPS dans la configuration Nginx, installe la redirection
depuis HTTP et programme le renouvellement automatique.

> **Tant que le certificat n'est pas émis, la connexion aux comptes ne
> fonctionnera pas.** Les cookies de session sont posés en `secure` : le
> navigateur refuse de les renvoyer sur une simple connexion HTTP. Ce n'est
> pas une panne, c'est l'ordre des étapes.

---

## Étape 9 — Vérifier

Ouvrez `https://aidarasa.com`, connectez-vous, et générez un cours — c'est le
test qui compte, puisque c'est l'opération que la limite de Vercel bridait.

En cas de doute, les journaux :

```bash
pm2 logs aidarasa --lines 100
```

---

## Publier une modification, ensuite

Depuis votre ordinateur, comme avant :

```bash
git push
```

Puis sur le VPS, **une seule commande** :

```bash
/var/www/aidarasa/deploy/deployer.sh
```

Elle récupère le code, réinstalle les dépendances, compile et recharge le
serveur, en s'arrêtant à la première erreur. La première fois, rendez-la
exécutable :

```bash
chmod +x /var/www/aidarasa/deploy/deployer.sh
```

Le déploiement n'est pas instantané au sens strict : pendant les quelques
secondes qui séparent la fin de la compilation du rechargement, un visiteur
déjà sur le site peut voir sa page se recharger d'elle-même. Sur une
plateforme de formation, c'est sans conséquence.

**Ce qui n'est plus automatique** par rapport à Vercel : `git push` ne déploie
plus tout seul. C'est le prix du contrôle — et la raison pour laquelle le
script existe.

Pour appliquer une évolution du schéma de base, depuis votre ordinateur :

```bash
npm run db:generate
```

---

## Ce que le VPS change

- **Plus de limite de 60 secondes.** La génération d'un cours complet avec ses
  illustrations et sa voix off n'est plus coupée en cours de route. Les
  déclarations `maxDuration = 60` présentes dans le code étaient propres à
  Vercel : elles n'ont plus aucun effet ici, et ne gênent pas.
- **La génération vidéo reste hors de portée** malgré tout : Runway, Pika et
  HeyGen répondent par un identifiant de tâche et travaillent plusieurs
  minutes. Les rendre exploitables demande une file d'attente et un stockage
  de tâches, pas seulement du temps d'exécution. Les clés sont déclarables et
  testables, la génération n'est pas branchée, et le panneau le dit.
- **Vous devenez responsable des mises à jour système.** Une fois par mois :

  ```bash
  sudo apt-get update && sudo apt-get upgrade -y
  ```

---

## Dépannage

Avant de chercher, demandez son état à la machine :

```bash
bash /var/www/aidarasa/deploy/diagnostic.sh
```

Une page qui rassemble la version déployée, l'état du serveur et de Nginx, la
présence du certificat, la joignabilité de la base et les 30 dernières
erreurs. **Elle n'affiche aucun secret** — les variables d'environnement y
figurent par leur nom et par « rempli / vide » seulement, jamais par leur
valeur. Vous pouvez donc la coller telle quelle dans une demande d'aide.

| Symptôme | Cause la plus fréquente |
|---|---|
| `502 Bad Gateway` | Le serveur Node est arrêté → `pm2 status`, puis `pm2 logs aidarasa` |
| La compilation s'arrête sur `Killed` | Mémoire insuffisante → étape 2, le fichier d'échange |
| Connexion impossible, retour au formulaire | Site servi en HTTP → le certificat de l'étape 8 |
| « Base de données non configurée » | `.env` absent ou `DATABASE_URL` vide dans `/var/www/aidarasa/.env` |
| Connexion à la base refusée | L'IP du VPS n'est pas autorisée côté hébergeur de la base |
| Les emails ne partent pas | Variables `SMTP_*` absentes → les envois sont alors seulement journalisés |
| Une modification de `NEXT_PUBLIC_APP_URL` reste sans effet | Ces variables sont figées à la compilation → relancer `npm run build` |
| Un `502` juste après un déploiement | Consultez `pm2 logs` : une erreur de compilation laisse l'ancienne version en place, c'est le comportement voulu |

---

## Créer le compte propriétaire (première installation seulement)

Ouvrez `https://aidarasa.com/register` et créez votre compte avec le type
**Organisation**.

**Le tout premier compte de la plateforme devient automatiquement Super Admin
et il est activé immédiatement.** Tous les comptes suivants passeront par la
file de validation.

---

## Comment fonctionne la validation

```
Inscription client PRO  →  statut EN ATTENTE  →  Super Admin valide + accorde des droits  →  ACTIF
Inscription étudiant    →  statut EN ATTENTE  →  Admin PRO valide + ouvre des formations  →  ACTIF
Formation payante       →  l'étudiant déclare son règlement  →  l'Admin constate le paiement  →  accès ouvert
```

Aucun compte en attente ne peut se connecter : la vérification a lieu côté
serveur, dans la route de connexion, pas seulement dans l'interface. De même,
l'accès à une formation payante est refusé côté serveur tant que le règlement
n'est pas constaté — valider l'inscription ne suffit pas.

**Ce que le Super Admin accorde à un Admin PRO** (cases à cocher au moment de
la validation) : créer/modifier des cours, publier, valider les étudiants,
personnaliser la marque blanche, utiliser ses propres clés API, exporter et
intégrer.

**Ce que l'Admin PRO accorde à un étudiant** : la liste précise des formations
auxquelles il aura accès. Il communique à ses étudiants le **code
d'inscription** de son organisation (visible sur sa page Validations).

---

## Sécurité mise en place

- **Mots de passe** : jamais stockés en clair, empreintes bcrypt à 12 tours.
  Minimum 10 caractères avec majuscule, minuscule et chiffre.
- **Sessions** : jeton opaque aléatoire de 32 octets, stocké **haché en
  SHA-256** — une fuite de la base ne permet pas de rejouer une session.
  Cookie `httpOnly` + `secure` + `sameSite=lax`, expiration 7 jours, révocable.
- **Anti-bourrage** : compte verrouillé 15 minutes après 5 échecs. Message
  d'erreur identique pour un email inconnu et un mot de passe faux, afin de ne
  pas révéler quels comptes existent.
- **Clés API** : chiffrées en AES-256-GCM avant insertion en base. Jamais
  renvoyées au navigateur — seul un aperçu masqué est exposé. Les appels IA se
  font uniquement côté serveur.
- **Cloisonnement multi-tenant** : chaque route vérifie que l'Admin PRO agit
  bien sur sa propre organisation.
- **Journal d'audit** : chaque inscription, connexion, validation, refus,
  modification de clé et consultation de compte par le Super Admin est tracée
  avec l'auteur, la cible et l'adresse IP.
- **Middleware** : redirige vers `/login` toute tentative d'accès au tableau de
  bord sans session. L'autorisation réelle est revérifiée dans chaque route
  serveur — le middleware n'est qu'une première barrière.
