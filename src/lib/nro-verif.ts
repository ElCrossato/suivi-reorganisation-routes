// Vérification bande casier + feuille détail par route.
// Enregistrée dans le document Firestore de la réorganisation :
//   verifs { <id route>: { ...vérification } }
import { FieldPath, deleteField, doc, getDoc, updateDoc } from "firebase/firestore";
import { REORGS, db } from "@/lib/firebase";

export const BANDE = ["Ok", "Ptouch", "Impression"] as const;
export const ETATS = ["Ok", "Fait", "En cours", "Aucune", "À faire"] as const;
export const DIRECTOIRE = ["Ok", "À faire", "En cours"] as const;
export const CASIERS = ["A-62", "A-32", "A-33"] as const;
export const AVANT = [
  ["vacantsRemis", "Vacants remis"],
  ["vacants", "Vacants"],
  ["pdrG", "PDR-G"],
] as const;
export const CHECKLIST = [
  "Support facteur / SUF / colis",
  "Edit Book à jour",
  "Constructions à venir",
  "Guichets",
  "Directs",
  "Vacants à jour",
  "Titulaire de la route",
] as const;

export interface Correction {
  id: string;
  rue: string;
  adresse: string;
  typePdr: string;
  vacant: string;
  manqueCasier: boolean;
  manqueGia: boolean;
  note: string;
  existe: boolean;
  nexistePas: boolean;
  ok: boolean;
}

export interface Verif {
  achemineur: string;
  agent: string;
  vacantsRemis: boolean;
  vacants: boolean;
  pdrG: boolean;
  bande: string;
  brouillonReg: string;
  brouillon1000: string;
  validReg: string;
  valid1000: string;
  dateEffectue: string;
  audit: boolean;
  directoire: string;
  notes: string;
  dateDetail: string;
  la: string;
  aPied: string;
  casier: string;
  formatCasier: string;
  casier1000: string;
  corrections: Correction[];
  checklist: Record<string, { ok: boolean; note: string }>;
}

export const emptyVerif = (): Verif => ({
  achemineur: "",
  agent: "",
  vacantsRemis: false,
  vacants: false,
  pdrG: false,
  bande: "",
  brouillonReg: "",
  brouillon1000: "",
  validReg: "",
  valid1000: "",
  dateEffectue: "",
  audit: false,
  directoire: "",
  notes: "",
  dateDetail: "",
  la: "",
  aPied: "",
  casier: "",
  formatCasier: "",
  casier1000: "",
  corrections: [],
  checklist: {},
});

export const emptyCorrection = (): Correction => ({
  id: Math.random().toString(36).slice(2, 10),
  rue: "",
  adresse: "",
  typePdr: "",
  vacant: "",
  manqueCasier: false,
  manqueGia: false,
  note: "",
  existe: false,
  nexistePas: false,
  ok: false,
});

const s = (v: unknown) => (typeof v === "string" ? v : "");
const b = (v: unknown) => v === true;

/** Lit une vérification en tolérant les champs manquants (versions futures). */
function parse(raw: unknown): Verif | null {
  try {
    const o = raw as Record<string, unknown>;
    if (!o || typeof o !== "object") return null;
    const base = emptyVerif();
    const out: Verif = { ...base };
    for (const k of Object.keys(base) as (keyof Verif)[]) {
      const v = o[k];
      if (k === "corrections" || k === "checklist") continue;
      if (typeof base[k] === "boolean") (out as unknown as Record<string, unknown>)[k] = b(v);
      else (out as unknown as Record<string, unknown>)[k] = s(v);
    }
    out.corrections = Array.isArray(o.corrections)
      ? o.corrections
          .filter((c): c is Record<string, unknown> => !!c && typeof c === "object")
          .map((c) => ({
            id: s(c.id) || emptyCorrection().id,
            rue: s(c.rue),
            adresse: s(c.adresse),
            typePdr: s(c.typePdr),
            vacant: s(c.vacant),
            manqueCasier: b(c.manqueCasier),
            manqueGia: b(c.manqueGia),
            note: s(c.note),
            existe: b(c.existe),
            nexistePas: b(c.nexistePas),
            ok: b(c.ok),
          }))
      : [];
    const cl = o.checklist && typeof o.checklist === "object" ? (o.checklist as Record<string, unknown>) : {};
    for (const [k, v] of Object.entries(cl)) {
      if (v && typeof v === "object") {
        const x = v as Record<string, unknown>;
        out.checklist[k] = { ok: b(x.ok), note: s(x.note) };
      }
    }
    return out;
  } catch {
    return null;
  }
}

export type VerifRow = { data: Verif };

const ref = (id: string) => doc(db, REORGS, id);

/** Vérifications de toutes les routes d’une réorganisation, par id de route. */
export async function fetchVerifs(reorgId: string): Promise<Record<string, VerifRow>> {
  const snap = await getDoc(ref(reorgId));
  const out: Record<string, VerifRow> = {};
  if (!snap.exists()) return out;
  const all = (snap.data().verifs ?? {}) as Record<string, unknown>;
  for (const [routeId, raw] of Object.entries(all)) {
    const data = parse(raw);
    if (data) out[routeId] = { data };
  }
  return out;
}

export async function saveVerif(reorgId: string, routeId: string, data: Verif): Promise<VerifRow> {
  // Copie JSON : retire toute valeur non sérialisable avant l’envoi.
  const clean = JSON.parse(JSON.stringify(data)) as Verif;
  await updateDoc(ref(reorgId), new FieldPath("verifs", routeId), clean);
  return { data: clean };
}

export async function deleteVerif(reorgId: string, routeId: string): Promise<void> {
  await updateDoc(ref(reorgId), new FieldPath("verifs", routeId), deleteField());
}

/** Nombre d’éléments à refaire / corriger, pour le résumé du tableau. */
export function summary(v: Verif | undefined) {
  if (!v) return null;
  const aRefaire = v.corrections.filter((c) => !c.ok).length;
  return { corrections: v.corrections.length, ouvertes: aRefaire };
}
