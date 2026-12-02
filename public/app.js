const state = {
  meta: null,
  commandes: [],
  detailId: null,
};

const $ = (sel) => document.querySelector(sel);
const overlay = $("#overlay");
const overlayContent = $("#overlay-content");

async function api(path, options) {
  const res = await fetch(`/api${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Erreur serveur");
  return data;
}

function formatMoney(n) {
  if (n === null || n === undefined) return "—";
  return `${Math.round(n).toLocaleString("fr-FR")} FCFA`;
}

function formatDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso.replace(" ", "T") + "Z");
  return d.toLocaleString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function statutColorVar(statut) {
  return `var(--c-${statut})`;
}

function toast(message) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = message;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

function closeOverlay() {
  overlay.classList.add("hidden");
  overlay.classList.remove("center");
  overlayContent.innerHTML = "";
  state.detailId = null;
}

overlay.addEventListener("click", (e) => {
  if (e.target === overlay) closeOverlay();
});

// ---------- Chargement initial ----------

async function loadMeta() {
  state.meta = await api("/meta");

  const fStatut = $("#f-statut");
  for (const s of state.meta.statuts) {
    fStatut.insertAdjacentHTML("beforeend", `<option value="${s.key}">${s.label}</option>`);
  }
  fStatut.insertAdjacentHTML(
    "beforeend",
    `<option value="${state.meta.statutAnnulee}">Annulée</option>`
  );

  const fMode = $("#f-mode");
  for (const m of state.meta.modesPaiement) {
    fMode.insertAdjacentHTML("beforeend", `<option value="${m.key}">${m.label}</option>`);
  }
}

async function loadStats() {
  const s = await api("/stats");
  $("#stats").innerHTML = `
    <div class="stat-card">
      <div class="value">${s.commandesActives}</div>
      <div class="label">Commandes en cours</div>
    </div>
    <div class="stat-card">
      <div class="value">${formatMoney(s.montantAPercevoir)}</div>
      <div class="label">Reste à percevoir</div>
    </div>
    <div class="stat-card">
      <div class="value">${s.livreesCeMois}</div>
      <div class="label">Livrées ce mois</div>
    </div>
    <div class="stat-card">
      <div class="value">${s.totalCommandes}</div>
      <div class="label">Total commandes</div>
    </div>
  `;
}

function currentFilters() {
  const params = new URLSearchParams();
  const q = $("#f-search").value.trim();
  const statut = $("#f-statut").value;
  const mode = $("#f-mode").value;
  const paiement = $("#f-paiement").value;
  if (q) params.set("q", q);
  if (statut) params.set("statut", statut);
  if (mode) params.set("mode_paiement", mode);
  if (paiement) params.set("paiement", paiement);
  return params.toString();
}

async function loadListe() {
  const qs = currentFilters();
  state.commandes = await api(`/commandes${qs ? "?" + qs : ""}`);
  renderListe();
}

function renderListe() {
  const el = $("#liste");
  if (state.commandes.length === 0) {
    el.innerHTML = `<div class="empty-state">Aucune commande ne correspond à ces filtres.</div>`;
    return;
  }
  el.innerHTML = state.commandes
    .map((c) => {
      const paiementLabel =
        c.statut_paiement === "paye"
          ? "Payé"
          : c.statut_paiement === "partiel"
          ? "Partiel"
          : "Non payé";
      return `
        <div class="commande-card" data-id="${c.id}">
          <div class="commande-main">
            <div class="client">${escapeHtml(c.client_nom)}</div>
            <div class="desc">${escapeHtml(c.description)}</div>
          </div>
          <span class="badge" style="background:${statutColorVar(c.statut)}">${c.statut_label}</span>
          <div class="commande-meta">
            <div class="montant">${formatMoney(c.prix_vente)}</div>
            <div class="reste">${c.reste_a_payer > 0 ? formatMoney(c.reste_a_payer) + " restant" : paiementLabel}</div>
          </div>
        </div>
      `;
    })
    .join("");

  el.querySelectorAll(".commande-card").forEach((card) => {
    card.addEventListener("click", () => openDetail(Number(card.dataset.id)));
  });
}

function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]));
}

["#f-search", "#f-statut", "#f-mode", "#f-paiement"].forEach((sel) => {
  $(sel).addEventListener("input", debounce(loadListe, 250));
});

function debounce(fn, delay) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), delay);
  };
}

async function refreshAll() {
  await Promise.all([loadStats(), loadListe()]);
}

// ---------- Formulaire nouvelle commande ----------

function modeOptionsHtml(selected) {
  return state.meta.modesPaiement
    .map((m) => `<option value="${m.key}" ${m.key === selected ? "selected" : ""}>${m.label}</option>`)
    .join("");
}

function categorieOptionsHtml(selected) {
  return state.meta.categories
    .map((c) => `<option value="${c}" ${c === selected ? "selected" : ""}>${c}</option>`)
    .join("");
}

function openNouvelle() {
  overlay.classList.remove("hidden");
  overlay.classList.add("center");
  overlayContent.innerHTML = `
    <div class="panel-header">
      <h2>Nouvelle commande</h2>
      <button class="close-x" id="close-nouvelle">&times;</button>
    </div>
    <form id="form-nouvelle">
      <div class="field-row">
        <div class="field">
          <label>Client *</label>
          <input name="client_nom" required placeholder="Nom du client" />
        </div>
        <div class="field">
          <label>Téléphone</label>
          <input name="client_telephone" placeholder="+223 ..." />
        </div>
      </div>
      <div class="field-row">
        <div class="field">
          <label>Catégorie</label>
          <select name="categorie">
            <option value="">—</option>
            ${categorieOptionsHtml()}
          </select>
        </div>
        <div class="field">
          <label>Fournisseur</label>
          <input name="fournisseur" placeholder="Nom / boutique fournisseur" />
        </div>
      </div>
      <div class="field">
        <label>Article *</label>
        <textarea name="description" required placeholder="Modèle, taille / pointure, couleur, quantité…"></textarea>
      </div>
      <div class="field-row">
        <div class="field">
          <label>Destination</label>
          <input name="destination" value="Bamako" />
        </div>
        <div class="field">
          <label>Prix d'achat (fournisseur)</label>
          <input name="prix_achat" type="number" min="0" step="any" placeholder="facultatif" />
        </div>
      </div>
      <div class="field">
        <label>Prix de vente (client) *</label>
        <input name="prix_vente" type="number" min="0" step="any" required />
      </div>
      <div class="field">
        <label>Mode de paiement *</label>
        <select name="mode_paiement" id="n-mode-paiement" required>
          <option value="">Choisir…</option>
          ${modeOptionsHtml()}
        </select>
      </div>
      <div id="n-paiement-initial-zone"></div>
      <div class="field">
        <label>Notes</label>
        <textarea name="notes" placeholder="facultatif"></textarea>
      </div>
      <button type="submit" class="btn btn-primary" style="width:100%">Créer la commande</button>
    </form>
  `;

  $("#close-nouvelle").addEventListener("click", closeOverlay);
  $("#n-mode-paiement").addEventListener("change", (e) => renderPaiementInitialZone(e.target.value));
  $("#form-nouvelle").addEventListener("submit", submitNouvelle);
}

function renderPaiementInitialZone(mode) {
  const zone = $("#n-paiement-initial-zone");
  if (!zone) return;
  if (!mode || mode === "total_livraison") {
    zone.innerHTML = mode
      ? `<p class="hint">Client premium : aucune avance. Il paiera le montant total à la livraison.</p>`
      : "";
    return;
  }
  const label =
    mode === "total_commande"
      ? "Montant payé à la commande"
      : "Avance versée à la commande";
  zone.innerHTML = `
    <div class="field-row">
      <div class="field">
        <label>${label}</label>
        <input name="paiement_initial" type="number" min="0" step="any" placeholder="0" />
      </div>
      <div class="field">
        <label>Moyen de paiement</label>
        <input name="paiement_initial_moyen" placeholder="Orange Money, espèces…" />
      </div>
    </div>
  `;
}

async function submitNouvelle(e) {
  e.preventDefault();
  const form = e.target;
  const data = Object.fromEntries(new FormData(form).entries());
  try {
    await api("/commandes", { method: "POST", body: JSON.stringify(data) });
    toast("Commande créée");
    closeOverlay();
    await refreshAll();
  } catch (err) {
    toast(err.message);
  }
}

// ---------- Détail d'une commande ----------

async function openDetail(id) {
  state.detailId = id;
  const c = await api(`/commandes/${id}`);
  renderDetail(c);
  overlay.classList.remove("hidden");
  overlay.classList.remove("center");
}

function renderDetail(c) {
  const margeHtml =
    c.prix_achat != null
      ? `<div class="col"><div class="v">${formatMoney(c.prix_vente - c.prix_achat)}</div><div class="l">Marge estimée</div></div>`
      : "";

  const statutPills = state.meta.statuts
    .map(
      (s) => `
        <button type="button" class="${s.key === c.statut ? "active" : ""}" data-statut="${s.key}">
          ${s.label}
        </button>`
    )
    .join("");

  const historiqueHtml = c.historique
    .map(
      (h) => `
        <li>
          <strong>${(state.meta.statuts.find((s) => s.key === h.statut) || { label: h.statut }).label || "Annulée"}</strong>
          ${h.commentaire ? ` — ${escapeHtml(h.commentaire)}` : ""}
          <div class="t-date">${formatDate(h.date)}</div>
        </li>`
    )
    .join("");

  const paiementsHtml =
    c.paiements.length === 0
      ? `<p class="hint">Aucun paiement enregistré.</p>`
      : c.paiements
          .map(
            (p) => `
            <div class="paiement-row">
              <span>${labelTypePaiement(p.type)} — ${formatMoney(p.montant)} ${p.moyen ? `(${escapeHtml(p.moyen)})` : ""}</span>
              <span>
                <span class="t-date">${formatDate(p.date)}</span>
                <button class="pm-del" data-pid="${p.id}">supprimer</button>
              </span>
            </div>`
          )
          .join("");

  overlayContent.innerHTML = `
    <div class="panel-header">
      <h2>${escapeHtml(c.client_nom)}</h2>
      <button class="close-x" id="close-detail">&times;</button>
    </div>

    <div class="card-box">
      <div><strong>${escapeHtml(c.description)}</strong></div>
      <div class="hint" style="margin-top:6px">
        ${c.categorie ? escapeHtml(c.categorie) + " · " : ""}
        ${c.fournisseur ? "Fournisseur : " + escapeHtml(c.fournisseur) + " · " : ""}
        Destination : ${escapeHtml(c.destination)}
      </div>
      ${c.client_telephone ? `<div class="hint">Tél : ${escapeHtml(c.client_telephone)}</div>` : ""}
      ${c.notes ? `<div class="hint">Notes : ${escapeHtml(c.notes)}</div>` : ""}
      <div style="margin-top:8px">
        <button class="btn btn-ghost btn-sm" id="btn-edit">Modifier les informations</button>
      </div>
    </div>

    <div class="section-title">Paiement — ${c.mode_paiement_label}</div>
    <div class="card-box">
      <div class="resume-paiement">
        <div class="col"><div class="v">${formatMoney(c.prix_vente)}</div><div class="l">Prix de vente</div></div>
        <div class="col"><div class="v">${formatMoney(c.montant_paye)}</div><div class="l">Payé</div></div>
        <div class="col"><div class="v">${formatMoney(c.reste_a_payer)}</div><div class="l">Reste à payer</div></div>
        ${margeHtml}
      </div>
      ${paiementsHtml}
      <form id="form-paiement" class="field-row" style="margin-top:10px; align-items:flex-end">
        <div class="field" style="flex:0 0 110px">
          <label>Type</label>
          <select name="type">
            <option value="avance">Avance</option>
            <option value="reliquat">Reliquat</option>
            <option value="total">Total</option>
          </select>
        </div>
        <div class="field" style="flex:0 0 110px">
          <label>Montant</label>
          <input name="montant" type="number" min="0" step="any" required />
        </div>
        <div class="field">
          <label>Moyen</label>
          <input name="moyen" placeholder="Orange Money…" />
        </div>
        <button class="btn btn-primary btn-sm" type="submit">Ajouter</button>
      </form>
    </div>

    <div class="section-title">Suivi logistique</div>
    <div class="card-box">
      <div class="statut-grid">${statutPills}</div>
      <button class="btn btn-danger btn-sm" id="btn-annuler" style="margin-top:10px">
        ${c.statut === "annulee" ? "Commande annulée" : "Annuler la commande"}
      </button>
      <ul class="timeline" style="margin-top:12px">${historiqueHtml}</ul>
    </div>
  `;

  $("#close-detail").addEventListener("click", closeOverlay);
  $("#btn-edit").addEventListener("click", () => openEdition(c));
  $("#btn-annuler").addEventListener("click", () => changerStatut(c.id, "annulee"));

  overlayContent.querySelectorAll(".statut-grid button").forEach((btn) => {
    btn.addEventListener("click", () => changerStatut(c.id, btn.dataset.statut));
  });

  overlayContent.querySelectorAll(".pm-del").forEach((btn) => {
    btn.addEventListener("click", () => supprimerPaiement(c.id, btn.dataset.pid));
  });

  $("#form-paiement").addEventListener("submit", (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target).entries());
    ajouterPaiement(c.id, data);
  });
}

function labelTypePaiement(type) {
  return { avance: "Avance", reliquat: "Reliquat", total: "Paiement total" }[type] || type;
}

async function changerStatut(id, statut) {
  const commentaire = window.prompt("Commentaire (facultatif) :", "") ?? "";
  try {
    await api(`/commandes/${id}/statut`, {
      method: "POST",
      body: JSON.stringify({ statut, commentaire }),
    });
    toast("Statut mis à jour");
    const c = await api(`/commandes/${id}`);
    renderDetail(c);
    await refreshAll();
  } catch (err) {
    toast(err.message);
  }
}

async function ajouterPaiement(id, data) {
  try {
    await api(`/commandes/${id}/paiements`, { method: "POST", body: JSON.stringify(data) });
    toast("Paiement enregistré");
    const c = await api(`/commandes/${id}`);
    renderDetail(c);
    await refreshAll();
  } catch (err) {
    toast(err.message);
  }
}

async function supprimerPaiement(id, paiementId) {
  if (!window.confirm("Supprimer ce paiement ?")) return;
  try {
    await api(`/commandes/${id}/paiements/${paiementId}`, { method: "DELETE" });
    toast("Paiement supprimé");
    const c = await api(`/commandes/${id}`);
    renderDetail(c);
    await refreshAll();
  } catch (err) {
    toast(err.message);
  }
}

function openEdition(c) {
  overlay.classList.add("center");
  overlayContent.innerHTML = `
    <div class="panel-header">
      <h2>Modifier la commande</h2>
      <button class="close-x" id="close-edit">&times;</button>
    </div>
    <form id="form-edit">
      <div class="field-row">
        <div class="field">
          <label>Client *</label>
          <input name="client_nom" required value="${escapeHtml(c.client_nom)}" />
        </div>
        <div class="field">
          <label>Téléphone</label>
          <input name="client_telephone" value="${escapeHtml(c.client_telephone || "")}" />
        </div>
      </div>
      <div class="field-row">
        <div class="field">
          <label>Catégorie</label>
          <select name="categorie">
            <option value="">—</option>
            ${categorieOptionsHtml(c.categorie)}
          </select>
        </div>
        <div class="field">
          <label>Fournisseur</label>
          <input name="fournisseur" value="${escapeHtml(c.fournisseur || "")}" />
        </div>
      </div>
      <div class="field">
        <label>Article *</label>
        <textarea name="description" required>${escapeHtml(c.description)}</textarea>
      </div>
      <div class="field-row">
        <div class="field">
          <label>Destination</label>
          <input name="destination" value="${escapeHtml(c.destination)}" />
        </div>
        <div class="field">
          <label>Prix d'achat</label>
          <input name="prix_achat" type="number" min="0" step="any" value="${c.prix_achat ?? ""}" />
        </div>
      </div>
      <div class="field">
        <label>Prix de vente *</label>
        <input name="prix_vente" type="number" min="0" step="any" required value="${c.prix_vente}" />
      </div>
      <div class="field">
        <label>Mode de paiement *</label>
        <select name="mode_paiement" required>${modeOptionsHtml(c.mode_paiement)}</select>
      </div>
      <div class="field">
        <label>Notes</label>
        <textarea name="notes">${escapeHtml(c.notes || "")}</textarea>
      </div>
      <button type="submit" class="btn btn-primary" style="width:100%">Enregistrer</button>
    </form>
  `;
  $("#close-edit").addEventListener("click", () => {
    overlay.classList.remove("center");
    openDetail(c.id);
  });
  $("#form-edit").addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target).entries());
    try {
      await api(`/commandes/${c.id}`, { method: "PUT", body: JSON.stringify(data) });
      toast("Commande modifiée");
      overlay.classList.remove("center");
      const updated = await api(`/commandes/${c.id}`);
      renderDetail(updated);
      await refreshAll();
    } catch (err) {
      toast(err.message);
    }
  });
}

// ---------- Init ----------

$("#btn-nouvelle").addEventListener("click", openNouvelle);

(async function init() {
  await loadMeta();
  await refreshAll();
})();
