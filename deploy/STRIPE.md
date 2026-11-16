# Activer Stripe dans AI Darasa

L'intégration gère deux flux indépendants : les abonnements mensuels/annuels à AI Darasa
(renouvellement automatique, compte Stripe de la plateforme), et les formations
(paiement unique encaissé par AI Darasa avec transfert automatique à l'organisme connecté).
AI Darasa ne prélève aucune commission sur les nouvelles commandes de formations :
le prix intégral est transféré à l'organisme. Les frais Stripe sont débités à AI Darasa.
L'organisme paie son abonnement pour la capacité d'étudiants prévue par sa formule.
Les étudiants ne créent pas de formations ; l'accès aux formations payantes exige un règlement confirmé.
La licence à vie utilise un paiement unique.

## 1. Base de données et environnement

Sauvegarder la base, puis appliquer **deploy/stripe.sql** sur la base MySQL/MariaDB cible
avant de déployer le code, puis appliquer **deploy/stripe-commission.sql** une seule fois.
Si stripe.sql a déjà été appliqué, appliquer seulement stripe-commission.sql : elle ajoute
deux colonnes facultatives aux paiements existants. Ne pas employer le journal Drizzle historique PostgreSQL de ce dépôt pour
cette migration. Tester d'abord sur une base de staging distincte de la production.

Installer les dépendances avec `npm ci`. Renseigner les variables serveur dans `.env`
(jamais dans un fichier versionné, ni sous un nom `NEXT_PUBLIC_` pour les secrets) :

```dotenv
NEXT_PUBLIC_APP_URL=https://aidarasa.com
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_CONNECT_WEBHOOK_SECRET=whsec_...
```

Les trois secrets proviennent du même environnement Stripe (test ou production).
Utiliser une base distincte entre test et production : les identifiants Stripe enregistrés
ne sont pas interchangeables. Ne pas simplement remplacer les clés de test sur la même base.
L'origine de l'URL doit correspondre exactement à celle du navigateur. Localement, utiliser
`http://localhost:3000` et faire correspondre le port. Reconstruire puis redémarrer l'application
selon DEPLOIEMENT.md, sans lancer une compilation dans le cache d'un serveur de développement actif.

## 2. Configuration Stripe

Dans le Dashboard de la plateforme :

- Activer **Connect**, avec des comptes Standard et des paiements avec destination
  (`transfer_data.destination`, sans `application_fee_amount` pour les nouvelles commandes). Le compte destinataire doit
  avoir la capacité `transfers` active et les virements activés. Les pays de la plateforme
  et des organismes doivent être compatibles avec ce flux. Le code n'utilise pas `on_behalf_of`.
- Créer deux destinations webhook vers `https://aidarasa.com/api/stripe/webhook`,
  l'une pour **votre compte**, l'autre pour **les comptes connectés**.
- Choisir la version d'API **2026-08-26.dahlia**, identique à celle du SDK dans le code.
- Copier chaque secret de signature dans sa variable correspondante.
- Configurer le **portail client** : consultation des factures, mise à jour du moyen de
  paiement et résiliation en fin de période. Désactiver les changements de formule,
  de quantité et les essais gratuits : ils ne sont pas gérés par cette intégration.
- Activer les emails Stripe de reçu, facture, paiement échoué et authentification requise.

Événements pour le compte plateforme :

```text
checkout.session.completed
checkout.session.async_payment_succeeded
checkout.session.async_payment_failed
customer.subscription.created
customer.subscription.updated
customer.subscription.deleted
invoice.paid
invoice.payment_failed
charge.refunded
```

Événements pour les comptes connectés :

```text
checkout.session.completed
checkout.session.async_payment_succeeded
checkout.session.async_payment_failed
charge.refunded
```

Les prix Stripe sont créés à partir du tarif enregistré côté serveur. Aucun identifiant
de produit ou de prix n'est à saisir. EUR/USD sont convertis en centimes ; XOF/XAF
restent en unités. Les formations acceptent aussi MAD, GBP, CAD et CHF, sous réserve
de disponibilité de la devise et du pays sur le compte Stripe concerné.

Une clé restreinte `rk_test_` ou `rk_live_` est acceptée. Elle doit autoriser les opérations
utilisées : création de comptes et Account Links, Checkout, Billing et portail client,
lecture des PaymentIntents et des paiements, ainsi que les transferts et commissions
nécessaires aux paiements avec destination. Conserver les droits sur les comptes connectés
pour les anciennes commandes directes. En cas de refus, consulter la requête Stripe
correspondante : l'application affiche sa référence sans exposer la clé.

## 3. Parcours utilisateur

**Organisme → AI Darasa :** dans « Mon abonnement », choisir une formule puis la carte
bancaire pour ouvrir Checkout. Une demande déjà en attente dispose du bouton « Payer
avec Stripe ». Mensuel et annuel sont récurrents ; à vie est un paiement unique.
Une fois le paiement confirmé, l'abonnement est activé et son échéance est celle de Stripe.
Le bouton de facturation ouvre le portail Stripe pour les factures, la carte et la résiliation.
Une seconde souscription est refusée tant qu'une autre est active ou encore facturable.
Les changements de formule avec prorata ne font pas partie de cette intégration.

**Étudiant → AI Darasa → organisme :** l'Admin PRO ouvre « Paiements des formations », connecte
son organisme et termine la vérification demandée par Stripe. L'étudiant connecté et
validé trouve « Payer AI Darasa avec Stripe » sur la fiche d'une formation payante.
Pour 100 EUR, l'organisme reçoit 100 EUR sur son solde Stripe, sans commission AI Darasa.
Les frais Stripe sont débités à la plateforme. Le virement bancaire suit le calendrier
Stripe du compte connecté.
Les règles préexistantes de validation des comptes restent applicables.

Le navigateur ne fournit ni montant ni bénéficiaire. Le retour utilisateur relit Stripe
avec une session authentifiée ; les webhooks fonctionnent aussi quand l'acheteur ferme
son navigateur. Une commande conserve le tarif initial, réutilise sa session ouverte et
sérialise les reprises. Les notifications répétées ne doublent pas l'activation.
La confirmation vérifie également le PaymentIntent, sa destination et sa commission.
Les commandes directes créées avant cette mise à jour conservent leur ancien circuit,
même lors d'une reprise. Les commandes déjà enregistrées avec une commission conservent
leur répartition initiale pour permettre la confirmation des paiements engagés.

Les paiements manuels restent disponibles. Une demande d'abonnement déjà liée à une
session Stripe se gère dans Stripe, afin de ne pas désynchroniser l'accès et les prélèvements.
Pour un paiement abandonné, le même bouton reprend Checkout ; après expiration il en
crée un nouveau. Un échec de prélèvement d'abonnement se régularise depuis le portail.

## 4. Recette avant production

```bash
npm run test:stripe
npx tsc --noEmit
```

Les tests automatisés utilisent le SDK réel pour les signatures et des substituts en
mémoire pour MySQL/Stripe. Ils ne remplacent pas une recette avec Stripe en mode test.

Sur le staging avec une vraie base et les webhooks de test :

1. Créer un organisme validé, un Admin PRO et un étudiant validé.
2. Payer chaque période d'abonnement. Carte de test : `4242 4242 4242 4242`, date future,
   CVC quelconque. Tester aussi l'authentification (`4000 0025 0000 3155`) et le refus
   (`4000 0000 0000 9995`). N'utiliser ces cartes qu'en mode test.
3. Connecter un organisme de test et payer une formation. Vérifier que la vente apparaît
   dans le compte AI Darasa, que l'organisme reçoit le prix intégral sans commission AI Darasa,
   que l'inscription passe à APPROVED et que le cours s'ouvre.
4. Fermer Checkout avant retour : le webhook doit tout de même ouvrir l'accès après paiement.
5. Renvoyer le même événement depuis Stripe : une seule activation/audit de paiement.
6. Tester deux onglets : même session de paiement ; aucune nouvelle vente après confirmation.
7. Tester annulation, expiration, échec différé puis reprise, ainsi qu'un renouvellement
   payé/impayé (horloge de test Stripe ou scénario de test Billing).
8. Résilier depuis le portail : accès maintenu jusqu'à l'échéance payée, puis fermé.
9. Rembourser intégralement une formation ou une licence à vie : l'accès associé est révoqué.
10. Vérifier qu'un autre organisme/étudiant ne peut ni consulter le paiement ni ouvrir le portail.

Inspecter les livraisons webhook dans Stripe. Une erreur de traitement renvoie 500 pour
déclencher les reprises automatiques. Les refus de signature renvoient 400. Ne pas mettre
une authentification interactive ou une redirection devant l'URL webhook.

## Périmètre des remboursements et litiges

Un remboursement **intégral d'un paiement unique** révoque l'accès. Un remboursement
de formation avec destination doit être effectué depuis AI Darasa en annulant aussi
le transfert (`reverse_transfer=true` via l'API). Pour une ancienne commande avec commission,
rembourser aussi celle-ci (`refund_application_fee=true`). Vérifier les options équivalentes dans le Dashboard.
L'application ne déclenche pas ces opérations : elle traite leur notification. Sans
annulation du transfert, AI Darasa supporte le remboursement et l'organisme conserve sa part.
Les frais Stripe et les litiges sont à la charge de la plateforme pour ce flux.
Un remboursement
partiel le conserve. Pour un abonnement récurrent, rembourser une facture ne résilie pas
l'abonnement : utiliser séparément la résiliation Stripe. Les litiges/chargebacks doivent
être traités dans le Dashboard Stripe ; aucune politique automatique de révocation pour
litige n'est appliquée. Les changements de tarif en cours d'abonnement sont refusés par
la synchronisation : ne pas modifier directement les prix/quantités des abonnements existants.

Références : [Checkout et confirmation](https://docs.stripe.com/checkout/fulfillment),
[paiements avec destination Connect](https://docs.stripe.com/connect/destination-charges),
[cycle des abonnements](https://docs.stripe.com/billing/subscriptions/webhooks).
