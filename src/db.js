const path = require("path");
const fs = require("fs");
const { createClient } = require("@libsql/client");
const { STATUTS } = require("./constants");

const dataDir = path.join(__dirname, "..", "data");
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

// En local : fichier SQLite embarqué (aucun compte requis).
// En production (Render) : base Turso distante, persistante, via ces deux variables d'environnement.
const url = process.env.TURSO_DATABASE_URL || `file:${path.join(dataDir, "mamstyle.db")}`;
const authToken = process.env.TURSO_AUTH_TOKEN;

const client = createClient({ url, authToken, intMode: "number" });

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS commandes (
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
  )`,
  `CREATE TABLE IF NOT EXISTS statut_historique (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    commande_id INTEGER NOT NULL REFERENCES commandes(id) ON DELETE CASCADE,
    statut TEXT NOT NULL,
    date TEXT NOT NULL DEFAULT (datetime('now')),
    commentaire TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS paiements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    commande_id INTEGER NOT NULL REFERENCES commandes(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    montant REAL NOT NULL,
    date TEXT NOT NULL DEFAULT (datetime('now')),
    moyen TEXT,
    note TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_statut_historique_commande ON statut_historique(commande_id)`,
  `CREATE INDEX IF NOT EXISTS idx_paiements_commande ON paiements(commande_id)`,
];

let migration;
function migrate() {
  if (!migration) {
    migration = (async () => {
      for (const sql of SCHEMA_STATEMENTS) {
        await client.execute(sql);
      }
      // Garantit que chaque commande existante a au moins une entrée d'historique.
      await client.execute(`
        INSERT INTO statut_historique (commande_id, statut, date)
        SELECT id, statut, created_at FROM commandes
        WHERE id NOT IN (SELECT DISTINCT commande_id FROM statut_historique)
      `);
    })();
  }
  return migration;
}

function toObjects(rs) {
  return rs.rows.map((row) => {
    const obj = {};
    rs.columns.forEach((col, i) => {
      obj[col] = row[i];
    });
    return obj;
  });
}

async function all(sql, args = []) {
  const rs = await client.execute({ sql, args });
  return toObjects(rs);
}

async function get(sql, args = []) {
  const rows = await all(sql, args);
  return rows[0];
}

async function run(sql, args = []) {
  const rs = await client.execute({ sql, args });
  return {
    lastInsertRowid: rs.lastInsertRowid != null ? Number(rs.lastInsertRowid) : undefined,
    rowsAffected: rs.rowsAffected,
  };
}

module.exports = { client, migrate, all, get, run };
module.exports.STATUT_ORDER = STATUTS.map((s) => s.key);
