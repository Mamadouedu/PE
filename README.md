# MamStyle — Gestion des commandes

Outil de gestion des commandes pour MamStyle (vêtements, chaussures, accessoires importés).

## Fonctionnalités

- **Suivi logistique** de chaque commande, étape par étape :
  Nouvelle commande → Commandée chez le fournisseur → Reçue chez le fournisseur (expédiée) → En transit → Arrivée à destination (Bamako ou autre) → Livrée au client (+ Annulée à tout moment). Chaque changement de statut est horodaté et peut porter un commentaire ; l'historique complet est conservé.
- **Gestion des paiements**, avec 3 modes au choix par commande :
  1. Avance à la commande + reliquat à la livraison
  2. Paiement total à la commande
  3. Paiement total à la livraison (client premium, sans avance)

  Chaque paiement (avance / reliquat / total) est enregistré avec montant, date et moyen de paiement ; le montant payé et le reste à payer sont calculés automatiquement.
- **Tableau de bord** : commandes en cours, montant total à percevoir, commandes livrées ce mois.
- **Recherche et filtres** par client/téléphone/article, par statut, par mode de paiement, par statut de paiement.
- Interface web simple, utilisable sur téléphone ou ordinateur.

## Installation et lancement

```bash
npm install
npm start
```

Puis ouvrir http://localhost:3000 (le port peut être changé avec la variable d'environnement `PORT`).

En local, les données sont stockées dans un fichier SQLite local (`data/mamstyle.db`, créé automatiquement, non versionné). En production, l'application utilise [Turso](https://turso.tech) (base SQLite compatible, gratuite et persistante) via les variables d'environnement `TURSO_DATABASE_URL` et `TURSO_AUTH_TOKEN` — sans ces variables, elle retombe automatiquement sur le fichier local.

## Déploiement en ligne (Render + Turso, gratuit)

1. **Créer la base Turso** (gratuit) :
   - S'inscrire sur https://turso.tech
   - Créer une base : via leur interface web, ou avec leur CLI (`turso db create mamstyle`)
   - Récupérer l'URL de connexion (`libsql://....turso.io`) et créer un jeton d'accès (`turso db tokens create mamstyle`, ou via l'interface)

2. **Créer le service sur Render** (gratuit) :
   - S'inscrire sur https://render.com et connecter le compte GitHub
   - "New +" → "Blueprint", sélectionner le dépôt `Mamadouedu/PE` et la branche voulue (Render lit automatiquement `render.yaml`)
   - Lors de la création, renseigner les deux variables demandées : `TURSO_DATABASE_URL` et `TURSO_AUTH_TOKEN` (valeurs obtenues à l'étape 1)
   - Render construit et déploie automatiquement ; l'URL publique est fournie à la fin (ex. `https://mamstyle-commandes.onrender.com`)

Le plan gratuit de Render met le service en veille après 15 minutes d'inactivité (premier chargement un peu plus lent après une veille), mais les données restent toujours en sécurité sur Turso.

## Structure

- `server.js` — point d'entrée Express
- `src/db.js` — connexion et schéma SQLite
- `src/constants.js` — liste des statuts et modes de paiement
- `src/routes.js` — API REST (`/api/commandes`, `/api/stats`, `/api/meta`, …)
- `public/` — interface web (HTML/CSS/JS, sans dépendance de build)
