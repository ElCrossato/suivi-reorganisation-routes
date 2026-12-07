// Données des réorganisations dans Cloud Firestore.
// Un document par réorganisation (bureau) dans « nro_reorganisations » :
//   champs du bureau, items { code: { state, date } }, notes { code: texte },
//   horaires [ ... ], routes { id: { name, horaire, statut, done [ ... ] } }.
// Les codes contiennent des points (ex. A0.i) : on écrit donc avec FieldPath.
import {
  FieldPath,
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import { REORGS, db } from "@/lib/firebase";

export type ItemState = "done" | "na";

export interface Reorg {
  id: string;
  depot: string;
  depotCode: string;
  type: string;
  agent: string;
  chef: string;
  kickoff: string; // YYYY-MM-DD ou ""
  volumeStart: string;
  implementation: string;
  phaseNA: string[];
}

export interface Progress {
  items: Record<string, { rowId: number; state: ItemState; date: string }>;
  notes: Record<string, { rowId: number; text: string }>;
}

export class SaveMismatchError extends Error {
  constructor() {
    super("Les valeurs n’ont pas été enregistrées correctement.");
  }
}

const str = (v: unknown) => (typeof v === "string" ? v : "");
const ref = (id: string) => doc(db, REORGS, id);
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function mapReorg(id: string, d: Record<string, unknown>): Reorg {
  return {
    id,
    depot: str(d.depot) || "Sans nom",
    depotCode: str(d.depotCode),
    type: str(d.type),
    agent: str(d.agent),
    chef: str(d.chef),
    kickoff: str(d.kickoff),
    volumeStart: str(d.volumeStart),
    implementation: str(d.implementation),
    phaseNA: Array.isArray(d.phaseNA) ? d.phaseNA.filter((x): x is string => typeof x === "string") : [],
  };
}

export async function fetchReorgs(): Promise<Reorg[]> {
  const snap = await getDocs(collection(db, REORGS));
  return snap.docs
    .map((x) => mapReorg(x.id, x.data()))
    .sort((a, b) => a.depot.localeCompare(b.depot, "fr-CA", { numeric: true }));
}

type ReorgFields = Omit<Reorg, "id">;

export async function createReorg(f: ReorgFields): Promise<Reorg> {
  const r = await addDoc(collection(db, REORGS), {
    ...f,
    items: {},
    notes: {},
    horaires: [],
    routes: {},
    creeLe: serverTimestamp(),
  });
  return { id: r.id, ...f };
}

export async function updateReorg(id: string, changed: Partial<ReorgFields>): Promise<Reorg> {
  await updateDoc(ref(id), { ...changed });
  const snap = await getDoc(ref(id));
  if (!snap.exists()) throw new SaveMismatchError();
  return mapReorg(snap.id, snap.data());
}

/** Supprime la réorganisation avec son avancement, ses notes, ses routes et ses horaires. */
export async function deleteReorg(id: string): Promise<void> {
  await deleteDoc(ref(id));
}

export async function fetchProgress(reorgId: string): Promise<Progress> {
  const snap = await getDoc(ref(reorgId));
  const out: Progress = { items: {}, notes: {} };
  if (!snap.exists()) return out;
  const d = snap.data();
  const items = (d.items ?? {}) as Record<string, { state?: unknown; date?: unknown }>;
  for (const [code, v] of Object.entries(items)) {
    if (v && (v.state === "done" || v.state === "na")) out.items[code] = { rowId: 0, state: v.state, date: str(v.date) };
  }
  const notes = (d.notes ?? {}) as Record<string, unknown>;
  for (const [code, v] of Object.entries(notes)) {
    if (typeof v === "string" && v.trim()) out.notes[code] = { rowId: 0, text: v };
  }
  return out;
}

/** Fixe l’état d’un élément (null = à faire). */
export async function setItemState(
  reorgId: string,
  code: string,
  state: ItemState | null,
  _existing?: unknown,
): Promise<void> {
  await updateDoc(ref(reorgId), new FieldPath("items", code), state ? { state, date: today() } : deleteField());
}

export async function saveNote(reorgId: string, taskCode: string, text: string, _existing?: unknown): Promise<void> {
  const clean = text.trim();
  await updateDoc(ref(reorgId), new FieldPath("notes", taskCode), clean ? clean : deleteField());
}
