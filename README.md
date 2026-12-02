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

Les données sont stockées dans un fichier SQLite local (`data/mamstyle.db`, créé automatiquement, non versionné).

## Structure

- `server.js` — point d'entrée Express
- `src/db.js` — connexion et schéma SQLite
- `src/constants.js` — liste des statuts et modes de paiement
- `src/routes.js` — API REST (`/api/commandes`, `/api/stats`, `/api/meta`, …)
- `public/` — interface web (HTML/CSS/JS, sans dépendance de build)
