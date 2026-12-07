// Routes d’un bureau, choix d’horaires et étapes de pré-préparation faites,
// enregistrés dans le document Firestore de la réorganisation.
import { FieldPath, arrayRemove, arrayUnion, deleteField, doc, getDoc, updateDoc } from "firebase/firestore";
import { REORGS, db } from "@/lib/firebase";

export const STATUTS = ["Temps plein", "Temps partiel"] as const;
export type Statut = (typeof STATUTS)[number];

export interface RouteRec {
  id: string;
  name: string;
  horaire: string;
  statut: Statut | "";
  done: string[];
}
export interface HoraireRec {
  id: string;
  label: string;
}
export interface RoutesData {
  routes: RouteRec[];
  horaires: HoraireRec[];
}

const str = (v: unknown) => (typeof v === "string" ? v : "");
const ref = (id: string) => doc(db, REORGS, id);
export const naturalSort = (a: string, b: string) => a.localeCompare(b, "fr-CA", { numeric: true, sensitivity: "base" });
const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID().replace(/-/g, "").slice(0, 16)
    : Math.random().toString(36).slice(2, 14);

export async function fetchRoutes(reorgId: string): Promise<RoutesData> {
  const snap = await getDoc(ref(reorgId));
  const out: RoutesData = { routes: [], horaires: [] };
  if (!snap.exists()) return out;
  const d = snap.data();
  const routes = (d.routes ?? {}) as Record<string, Record<string, unknown>>;
  for (const [id, r] of Object.entries(routes)) {
    if (!r) continue;
    const s = r.statut;
    out.routes.push({
      id,
      name: str(r.name),
      horaire: str(r.horaire),
      statut: s === "Temps plein" || s === "Temps partiel" ? s : "",
      done: Array.isArray(r.done) ? r.done.filter((x): x is string => typeof x === "string") : [],
    });
  }
  const horaires = Array.isArray(d.horaires) ? d.horaires.filter((x): x is string => typeof x === "string") : [];
  out.horaires = horaires.map((label) => ({ id: label, label }));
  out.routes.sort((a, b) => naturalSort(a.name, b.name));
  out.horaires.sort((a, b) => naturalSort(a.label, b.label));
  return out;
}

export async function createRoute(
  reorgId: string,
  f: { name: string; horaire: string; statut: Statut | "" },
): Promise<void> {
  await updateDoc(ref(reorgId), new FieldPath("routes", newId()), {
    name: f.name,
    horaire: f.horaire,
    statut: f.statut,
    done: [],
  });
}

export async function updateRoute(
  reorgId: string,
  id: string,
  f: Partial<{ horaire: string; statut: Statut }>,
): Promise<void> {
  const pairs: unknown[] = [];
  if (f.horaire !== undefined) pairs.push(new FieldPath("routes", id, "horaire"), f.horaire);
  if (f.statut !== undefined) pairs.push(new FieldPath("routes", id, "statut"), f.statut);
  if (!pairs.length) return;
  const [first, value, ...rest] = pairs;
  await updateDoc(ref(reorgId), first as FieldPath, value, ...rest);
}

/** Coche / décoche une étape pour une route (opération atomique). */
export async function setStep(reorgId: string, id: string, codes: string[], on: boolean): Promise<void> {
  if (!codes.length) return;
  await updateDoc(ref(reorgId), new FieldPath("routes", id, "done"), on ? arrayUnion(...codes) : arrayRemove(...codes));
}

export async function deleteRoute(reorgId: string, id: string): Promise<void> {
  await updateDoc(ref(reorgId), new FieldPath("routes", id), deleteField());
}

export async function createHoraire(reorgId: string, label: string): Promise<void> {
  await updateDoc(ref(reorgId), { horaires: arrayUnion(label) });
}

export async function deleteHoraire(reorgId: string, label: string): Promise<void> {
  await updateDoc(ref(reorgId), { horaires: arrayRemove(label) });
}
