// Étapes du suivi logistique d'une commande, dans l'ordre.
const STATUTS = [
  { key: "nouvelle", label: "Nouvelle commande" },
  { key: "commandee_fournisseur", label: "Commandée chez le fournisseur" },
  { key: "recue_fournisseur", label: "Reçue chez le fournisseur (expédiée)" },
  { key: "en_transit", label: "En transit" },
  { key: "arrivee", label: "Arrivée à destination" },
  { key: "livree", label: "Livrée au client" },
];

const STATUT_ANNULEE = "annulee";

const STATUT_LABELS = Object.fromEntries(STATUTS.map((s) => [s.key, s.label]));
STATUT_LABELS[STATUT_ANNULEE] = "Annulée";

const MODES_PAIEMENT = [
  {
    key: "avance_reliquat",
    label: "Avance à la commande + reliquat à la livraison",
  },
  {
    key: "total_commande",
    label: "Paiement total à la commande",
  },
  {
    key: "total_livraison",
    label: "Paiement total à la livraison (client premium, sans avance)",
  },
];

const MODE_PAIEMENT_LABELS = Object.fromEntries(
  MODES_PAIEMENT.map((m) => [m.key, m.label])
);

const CATEGORIES = ["Vêtement", "Chaussure", "Accessoire", "Autre"];

module.exports = {
  STATUTS,
  STATUT_ANNULEE,
  STATUT_LABELS,
  MODES_PAIEMENT,
  MODE_PAIEMENT_LABELS,
  CATEGORIES,
};
