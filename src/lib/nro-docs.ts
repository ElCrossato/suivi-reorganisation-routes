// Documents de référence NRO, déposés dans la bibliothèque SharePoint
// « Documents / Documents NRO / <étape> » du site CPC/SPC Test Aéroport.
// Chaque document est relié à une ou plusieurs tâches (code) ou, sans code,
// aux documents généraux d'une étape.

const BASE = "https://cpggpc.sharepoint.com/sites/CPCSPCTestAroport/Shared%20Documents/Documents%20NRO";

export type DocKind = "pdf" | "excel" | "word";

export interface NroDoc {
  id: string;
  label: string;
  file: string;
  kind: DocKind;
  macros?: boolean;
  url: string;
  /** Emplacements : étape + tâche (null = document général de l'étape) */
  links: { phase: string; code: string | null }[];
}

function doc(
  folder: string,
  file: string,
  label: string,
  links: [string, string | null][],
): NroDoc {
  const ext = file.split(".").pop()?.toLowerCase() ?? "";
  const kind: DocKind = ext === "pdf" ? "pdf" : ext === "docx" ? "word" : "excel";
  const path = `${BASE}/${folder}/${encodeURIComponent(file)}`;
  return {
    id: `${folder}/${file}`,
    label,
    file,
    kind,
    macros: ext === "xlsm",
    // Les fichiers Office s'ouvrent dans Office pour le web.
    url: kind === "pdf" ? path : `${path}?web=1`,
    links: links.map(([phase, code]) => ({ phase, code })),
  };
}

export const NRO_DOCS: NroDoc[] = [
  // ----- A -----
  doc("A", "mapordering_template-f.pdf", "Modèle de commande de carte des points chauds", [
    ["A", "A2.a"],
    ["E", "E3.7"],
  ]),
  doc("A", "29-100-195f.pdf", "Aperçu de la stratégie de réorganisation – Facteur", [
    ["A", "A3"],
    ["D", "D10"],
  ]),
  doc("A", "cupw_notice_47.02-f.pdf", "Avis au STTP – Réorganisation touchant les facteurs", [["A", "A4"]]),
  doc("A", "33-086-780.pdf", "Demande de changement à une BLP", [["A", "A5"]]),
  doc("A", "audit-ef.xlsx", "Rapport d’audit de l’état de préparation du dépôt", [["A", "A8"]]),
  // ----- B -----
  doc("B", "pv_kit_employee-f.docx", "Trousse véhicule personnel – Employé", [["B", "B1.3"]]),
  doc("B", "pv_kit_supervisor-f.docx", "Trousse véhicule personnel – Superviseur", [["B", "B1.3"]]),
  doc("B", "case_blocking_discrepancies-ef.xlsx", "Anomalies de sectionnement de casier", [["B", "B2.4.b"]]),
  doc("B", "case_configuration-f.pdf", "Configuration des casiers", [["B", "B2.5"]]),
  doc("B", "weight_sheets-ef.xlsx", "Feuilles de pesée", [
    ["B", "B3.6.b"],
    ["C", "C8.a"],
  ]),
  doc("B", "volume_counter_hours_and_sign_in_sheets-ef.xlsx", "Heures des compteurs de volume et feuilles de signature", [
    ["B", "B3.6.e"],
    ["B", "B3.6.j"],
    ["C", "C12"],
  ]),
  doc("B", "pv_bid_sheet-f.xlsx", "Feuille de soumission – Véhicule privé", [["B", "B3.6.f"]]),
  doc("B", "high_density_coan_recording-ef.xlsx", "Relevé des cartes ACA à haute densité", [["B", "B3.9"]]),
  doc("B", "cost_benefit_analysis-ef.xlsx", "Analyse coûts-avantages", [["B", null]]),
  // ----- C -----
  doc("C", "document_packet_flowchart-f.pdf", "Arbre de décision pour document et paquet", [["C", null]]),
  // ----- D -----
  doc("D", "superintendent_assessment_validation-ef.xlsx", "Validation de l’évaluation du Chef (rapport ERMP)", [["D", "D2"]]),
  doc("D", "rir-ef.xlsm", "Rapport de redressement des itinéraires (RRI)", [
    ["D", "D8"],
    ["E", "E3.2"],
  ]),
  doc("D", "z_uncategorized-f.pdf", "Z. Non classés – Ramassages clients", [["D", "D9"]]),
  doc("D", "29-100-210f.pdf", "Résumé des préoccupations et des risques liés à un itinéraire", [["D", "D11"]]),
  doc("D", "ssd_rod_start_time-f.pdf", "Document de décision – Heures de début", [["D", null]]),
  // ----- E -----
  doc("E", "29-100-189.pdf", "Feuille de travail de validation des itinéraires", [["E", "E2.3"]]),
  doc("E", "29-100-190.pdf", "Feuille de suivi de la validation des itinéraires", [["E", "E2.3"]]),
  doc("E", "service_safety_synopsis-ef.docx", "Résumé service et SST", [["E", "E2.6"]]),
  doc("E", "s_superintendent_checklist-f.pdf", "S. Liste de contrôle du Chef", [["E", "E2.8"]]),
  doc("E", "meeting_notes-f.docx", "Notes de rencontre", [["E", "E3.9"]]),
  // ----- F -----
  doc("F", "load_unload_manual-ef.xlsx", "Étude de chargement et déchargement (manuel)", [["F", "F5"]]),
  doc("F", "timer_pro_load_template-f.xlsm", "Modèle Timer Pro – Chargement", [["F", "F5"]]),
  doc("F", "timer_pro_unload_template-f.xlsm", "Modèle Timer Pro – Déchargement", [["F", "F5"]]),
  // ----- G -----
  doc("G", "qq_comparison_tool-e.xlsm", "Outil de comparaison QQ", [["G", "G5"]]),
];

export interface PhaseDoc {
  doc: NroDoc;
  code: string | null;
}

export function docsForPhase(phase: string): PhaseDoc[] {
  const out: PhaseDoc[] = [];
  for (const d of NRO_DOCS) for (const l of d.links) if (l.phase === phase) out.push({ doc: d, code: l.code });
  return out;
}

export function docsForCode(code: string): NroDoc[] {
  return NRO_DOCS.filter((d) => d.links.some((l) => l.code === code));
}
