const path = require("path");
const fs = require("fs");
const Database = require("better-sqlite3");
const { STATUTS } = require("./constants");

const dataDir = path.join(__dirname, "..", "data");
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const db = new Database(path.join(dataDir, "mamstyle.db"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS commandes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    client_nom TEXT NOT NULL,
    client_telephone TEXT,
    categorie TEXT,
    description TEXT NOT NULL,
    fournisseur TEXT,
    destination TEXT NOT NULL DEFAULT 'Bamako',
    prix_achat REAL,
    prix_vente REAL NOT NULL,
    mode_paiement TEXT NOT NULL,
    statut TEXT NOT NULL DEFAULT 'nouvelle',
    notes TEXT
  );

  CREATE TABLE IF NOT EXISTS statut_historique (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    commande_id INTEGER NOT NULL REFERENCES commandes(id) ON DELETE CASCADE,
    statut TEXT NOT NULL,
    date TEXT NOT NULL DEFAULT (datetime('now')),
    commentaire TEXT
  );

  CREATE TABLE IF NOT EXISTS paiements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    commande_id INTEGER NOT NULL REFERENCES commandes(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    montant REAL NOT NULL,
    date TEXT NOT NULL DEFAULT (datetime('now')),
    moyen TEXT,
    note TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_statut_historique_commande ON statut_historique(commande_id);
  CREATE INDEX IF NOT EXISTS idx_paiements_commande ON paiements(commande_id);
`);

// Garantit que chaque commande existante a au moins une entrée d'historique.
const seedHistoryStmt = db.prepare(`
  INSERT INTO statut_historique (commande_id, statut, date)
  SELECT id, statut, created_at FROM commandes
  WHERE id NOT IN (SELECT DISTINCT commande_id FROM statut_historique)
`);
seedHistoryStmt.run();

module.exports = db;
module.exports.STATUT_ORDER = STATUTS.map((s) => s.key);
