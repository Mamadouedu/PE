const express = require("express");
const { all, get, run } = require("./db");
const {
  STATUTS,
  STATUT_ANNULEE,
  STATUT_LABELS,
  MODES_PAIEMENT,
  MODE_PAIEMENT_LABELS,
  CATEGORIES,
} = require("./constants");

const router = express.Router();

const VALID_STATUTS = new Set([...STATUTS.map((s) => s.key), STATUT_ANNULEE]);
const VALID_MODES = new Set(MODES_PAIEMENT.map((m) => m.key));
const VALID_PAIEMENT_TYPES = new Set(["avance", "reliquat", "total"]);

// Enveloppe les handlers async pour transmettre les erreurs à Express.
function ah(fn) {
  return (req, res, next) => fn(req, res, next).catch(next);
}

function paiementsPourCommande(commandeId) {
  return all(
    "SELECT * FROM paiements WHERE commande_id = ? ORDER BY date ASC, id ASC",
    [commandeId]
  );
}

function historiquePourCommande(commandeId) {
  return all(
    "SELECT * FROM statut_historique WHERE commande_id = ? ORDER BY date ASC, id ASC",
    [commandeId]
  );
}

async function enrichir(commande) {
  const paiements = await paiementsPourCommande(commande.id);
  const montantPaye = paiements.reduce((acc, p) => acc + p.montant, 0);
  const reste = Math.max(0, commande.prix_vente - montantPaye);
  let statutPaiement = "non_paye";
  if (montantPaye > 0 && reste > 0) statutPaiement = "partiel";
  if (reste <= 0 && commande.prix_vente > 0) statutPaiement = "paye";
  return {
    ...commande,
    montant_paye: montantPaye,
    reste_a_payer: reste,
    statut_paiement: statutPaiement,
    statut_label: STATUT_LABELS[commande.statut] || commande.statut,
    mode_paiement_label: MODE_PAIEMENT_LABELS[commande.mode_paiement] || commande.mode_paiement,
  };
}

router.get("/meta", (req, res) => {
  res.json({
    statuts: STATUTS,
    statutAnnulee: STATUT_ANNULEE,
    modesPaiement: MODES_PAIEMENT,
    categories: CATEGORIES,
  });
});

router.get(
  "/commandes",
  ah(async (req, res) => {
    const { statut, mode_paiement, paiement, q } = req.query;
    let sql = "SELECT * FROM commandes WHERE 1=1";
    const params = [];

    if (statut) {
      sql += " AND statut = ?";
      params.push(statut);
    }
    if (mode_paiement) {
      sql += " AND mode_paiement = ?";
      params.push(mode_paiement);
    }
    if (q) {
      sql += " AND (client_nom LIKE ? OR client_telephone LIKE ? OR description LIKE ?)";
      const like = `%${q}%`;
      params.push(like, like, like);
    }
    sql += " ORDER BY updated_at DESC";

    const rows = await all(sql, params);
    let commandes = await Promise.all(rows.map(enrichir));

    if (paiement) {
      commandes = commandes.filter((c) => c.statut_paiement === paiement);
    }

    res.json(commandes);
  })
);

router.get(
  "/stats",
  ah(async (req, res) => {
    const rows = await all("SELECT * FROM commandes");
    const commandes = await Promise.all(rows.map(enrichir));
    const actives = commandes.filter(
      (c) => c.statut !== "livree" && c.statut !== STATUT_ANNULEE
    );
    const livreesCeMois = commandes.filter((c) => {
      if (c.statut !== "livree") return false;
      const d = new Date(c.updated_at);
      const now = new Date();
      return d.getUTCFullYear() === now.getUTCFullYear() && d.getUTCMonth() === now.getUTCMonth();
    });
    const parStatut = {};
    for (const s of STATUTS) parStatut[s.key] = 0;
    parStatut[STATUT_ANNULEE] = 0;
    for (const c of commandes) parStatut[c.statut] = (parStatut[c.statut] || 0) + 1;

    res.json({
      totalCommandes: commandes.length,
      commandesActives: actives.length,
      montantAPercevoir: actives.reduce((acc, c) => acc + c.reste_a_payer, 0),
      livreesCeMois: livreesCeMois.length,
      parStatut,
    });
  })
);

router.get(
  "/commandes/:id",
  ah(async (req, res) => {
    const commande = await get("SELECT * FROM commandes WHERE id = ?", [req.params.id]);
    if (!commande) return res.status(404).json({ error: "Commande introuvable" });
    const enrichi = await enrichir(commande);
    res.json({
      ...enrichi,
      paiements: await paiementsPourCommande(commande.id),
      historique: await historiquePourCommande(commande.id),
    });
  })
);

router.post(
  "/commandes",
  ah(async (req, res) => {
    const {
      client_nom,
      client_telephone,
      categorie,
      description,
      fournisseur,
      destination,
      prix_achat,
      prix_vente,
      mode_paiement,
      notes,
      paiement_initial,
      paiement_initial_moyen,
    } = req.body;

    if (!client_nom || !description || !prix_vente || !mode_paiement) {
      return res.status(400).json({
        error: "client_nom, description, prix_vente et mode_paiement sont obligatoires",
      });
    }
    if (!VALID_MODES.has(mode_paiement)) {
      return res.status(400).json({ error: "mode_paiement invalide" });
    }

    const info = await run(
      `INSERT INTO commandes
        (client_nom, client_telephone, categorie, description, fournisseur, destination,
         prix_achat, prix_vente, mode_paiement, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        client_nom,
        client_telephone || null,
        categorie || null,
        description,
        fournisseur || null,
        destination || "Bamako",
        prix_achat != null && prix_achat !== "" ? Number(prix_achat) : null,
        Number(prix_vente),
        mode_paiement,
        notes || null,
      ]
    );
    const commandeId = info.lastInsertRowid;

    await run(
      "INSERT INTO statut_historique (commande_id, statut) VALUES (?, 'nouvelle')",
      [commandeId]
    );

    // Encaissement immédiat facultatif à la création (avance ou paiement total).
    const montantInitial = Number(paiement_initial);
    if (mode_paiement !== "total_livraison" && montantInitial > 0) {
      const type = mode_paiement === "total_commande" ? "total" : "avance";
      await run(
        "INSERT INTO paiements (commande_id, type, montant, moyen) VALUES (?, ?, ?, ?)",
        [commandeId, type, montantInitial, paiement_initial_moyen || null]
      );
    }

    const commande = await get("SELECT * FROM commandes WHERE id = ?", [commandeId]);
    res.status(201).json(await enrichir(commande));
  })
);

router.put(
  "/commandes/:id",
  ah(async (req, res) => {
    const commande = await get("SELECT * FROM commandes WHERE id = ?", [req.params.id]);
    if (!commande) return res.status(404).json({ error: "Commande introuvable" });

    const fields = [
      "client_nom",
      "client_telephone",
      "categorie",
      "description",
      "fournisseur",
      "destination",
      "prix_achat",
      "prix_vente",
      "mode_paiement",
      "notes",
    ];
    const updates = [];
    const params = [];
    for (const f of fields) {
      if (req.body[f] !== undefined) {
        updates.push(`${f} = ?`);
        let val = req.body[f];
        if ((f === "prix_achat" || f === "prix_vente") && val !== null && val !== "") {
          val = Number(val);
        }
        params.push(val === "" ? null : val);
      }
    }
    if (updates.length === 0) return res.json(await enrichir(commande));

    if (req.body.mode_paiement !== undefined && !VALID_MODES.has(req.body.mode_paiement)) {
      return res.status(400).json({ error: "mode_paiement invalide" });
    }

    updates.push("updated_at = datetime('now')");
    await run(`UPDATE commandes SET ${updates.join(", ")} WHERE id = ?`, [
      ...params,
      req.params.id,
    ]);
    const updated = await get("SELECT * FROM commandes WHERE id = ?", [req.params.id]);
    res.json(await enrichir(updated));
  })
);

router.post(
  "/commandes/:id/statut",
  ah(async (req, res) => {
    const { statut, commentaire } = req.body;
    if (!VALID_STATUTS.has(statut)) {
      return res.status(400).json({ error: "statut invalide" });
    }
    const commande = await get("SELECT * FROM commandes WHERE id = ?", [req.params.id]);
    if (!commande) return res.status(404).json({ error: "Commande introuvable" });

    await run(
      "INSERT INTO statut_historique (commande_id, statut, commentaire) VALUES (?, ?, ?)",
      [req.params.id, statut, commentaire || null]
    );
    await run("UPDATE commandes SET statut = ?, updated_at = datetime('now') WHERE id = ?", [
      statut,
      req.params.id,
    ]);

    const updated = await get("SELECT * FROM commandes WHERE id = ?", [req.params.id]);
    res.json({
      ...(await enrichir(updated)),
      historique: await historiquePourCommande(req.params.id),
    });
  })
);

router.post(
  "/commandes/:id/paiements",
  ah(async (req, res) => {
    const { type, montant, moyen, note } = req.body;
    if (!VALID_PAIEMENT_TYPES.has(type)) {
      return res.status(400).json({ error: "type de paiement invalide" });
    }
    const montantNum = Number(montant);
    if (!montantNum || montantNum <= 0) {
      return res.status(400).json({ error: "montant invalide" });
    }
    const commande = await get("SELECT * FROM commandes WHERE id = ?", [req.params.id]);
    if (!commande) return res.status(404).json({ error: "Commande introuvable" });

    await run(
      "INSERT INTO paiements (commande_id, type, montant, moyen, note) VALUES (?, ?, ?, ?, ?)",
      [req.params.id, type, montantNum, moyen || null, note || null]
    );
    await run("UPDATE commandes SET updated_at = datetime('now') WHERE id = ?", [req.params.id]);

    const updated = await get("SELECT * FROM commandes WHERE id = ?", [req.params.id]);
    res.status(201).json({
      ...(await enrichir(updated)),
      paiements: await paiementsPourCommande(req.params.id),
    });
  })
);

router.delete(
  "/commandes/:id/paiements/:paiementId",
  ah(async (req, res) => {
    const paiement = await get("SELECT * FROM paiements WHERE id = ? AND commande_id = ?", [
      req.params.paiementId,
      req.params.id,
    ]);
    if (!paiement) return res.status(404).json({ error: "Paiement introuvable" });

    await run("DELETE FROM paiements WHERE id = ?", [req.params.paiementId]);
    await run("UPDATE commandes SET updated_at = datetime('now') WHERE id = ?", [req.params.id]);

    const updated = await get("SELECT * FROM commandes WHERE id = ?", [req.params.id]);
    res.json({
      ...(await enrichir(updated)),
      paiements: await paiementsPourCommande(req.params.id),
    });
  })
);

module.exports = router;
