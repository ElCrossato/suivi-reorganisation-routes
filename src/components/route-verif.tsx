import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Loader2, Plus, Printer, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import type { RouteRec } from "@/lib/nro-routes";
import {
  AVANT,
  BANDE,
  CASIERS,
  CHECKLIST,
  DIRECTOIRE,
  ETATS,
  emptyCorrection,
  emptyVerif,
  saveVerif,
  type Correction,
  type Verif,
  type VerifRow,
} from "@/lib/nro-verif";
import { cn } from "@/lib/utils";

const NONE = "__aucun";

const fmtDate = (d: string) =>
  d ? new Date(`${d}T12:00:00`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric" }) : "—";

function Pick({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  options: readonly string[];
  onChange: (v: string) => void;
}) {
  const opts = value && !options.includes(value) ? [...options, value] : options;
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value || NONE} onValueChange={(v) => onChange(v === NONE ? "" : v)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>—</SelectItem>
          {opts.map((o) => (
            <SelectItem key={o} value={o}>
              {o}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function Field({ id, label, ...p }: { id: string; label: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} {...p} />
    </div>
  );
}

function Check({ id, label, checked, onChange }: { id: string; label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center gap-2">
      <Checkbox id={id} checked={checked} onCheckedChange={(v) => onChange(!!v)} />
      <Label htmlFor={id} className="font-normal">
        {label}
      </Label>
    </div>
  );
}

export function RouteVerif({
  reorgId,
  depot,
  depotCode,
  route,
  existing,
  onClose,
}: {
  reorgId: string;
  depot: string;
  depotCode: string;
  route: RouteRec;
  existing: VerifRow | undefined;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const key = ["nro", "verifs", reorgId] as const;
  const [saved, setSaved] = useState<Verif>(() => existing?.data ?? emptyVerif());
  const [v, setV] = useState<Verif>(saved);
  const [tab, setTab] = useState<"saisie" | "rapport">("saisie");
  const dirty = JSON.stringify(v) !== JSON.stringify(saved);
  const p = `v${route.id}`;

  const set = <K extends keyof Verif>(k: K, val: Verif[K]) => setV((x) => ({ ...x, [k]: val }));
  const setCorr = (id: string, patch: Partial<Correction>) =>
    setV((x) => ({ ...x, corrections: x.corrections.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
  const setCheck = (item: string, patch: Partial<{ ok: boolean; note: string }>) =>
    setV((x) => ({ ...x, checklist: { ...x.checklist, [item]: { ...(x.checklist[item] ?? { ok: false, note: "" }), ...patch } } }));

  const saveM = useMutation({
    retry: false,
    mutationFn: () => saveVerif(reorgId, route.id, v),
    onSuccess: (row) => {
      qc.setQueryData<Record<string, VerifRow>>(key, (d) => ({ ...(d ?? {}), [route.id]: row }));
      setSaved(row.data);
      toast.success(`Vérification de la route ${route.name} enregistrée`);
    },
    onError: (e) =>
      toast.error(e instanceof Error && /permission/i.test(e.message) ? "Accès refusé par Firebase." : "L’enregistrement dans Firebase a échoué. Réessayez."),
  });

  const back = async () => {
    if (dirty && !window.confirm("Quitter sans enregistrer ? Les modifications non enregistrées seront perdues.")) return;
    onClose();
  };

  const today = new Date().toISOString().slice(0, 10);
  const corrections = v.corrections.filter((c) => c.rue || c.adresse || c.note);
  const statusRows: [string, string][] = [
    ["Achemineur", v.achemineur || "—"],
    ["Agent en charge", v.agent || "—"],
    ["Bande à refaire", v.bande || "—"],
    ["Brouillon casier – régulière", v.brouillonReg || "—"],
    ["Brouillon casier – route 1000", v.brouillon1000 || "—"],
    ["Validation / impression – régulière", v.validReg || "—"],
    ["Validation / impression – route 1000", v.valid1000 || "—"],
    ["Date effectuée", (v.dateEffectue ? fmtDate(v.dateEffectue) : "—") + (v.audit ? " · AUDIT" : "")],
    ["Directoire à refaire et réimprimer", v.directoire || "—"],
    ...AVANT.map(([k, l]) => [l, v[k] ? "Fait" : "—"] as [string, string]),
  ];

  return (
    <section id="etape" tabIndex={-1} aria-labelledby="verif-titre" className="flex flex-col gap-4 outline-none">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => void back()}>
          <ArrowLeft aria-hidden="true" /> Routes
        </Button>
        <h2 id="verif-titre" className="text-lg font-semibold">
          Route {route.name} — vérification bande casier
        </h2>
        <div role="group" aria-label="Affichage" className="ml-auto flex gap-0.5 rounded-full bg-muted p-1">
          {(
            [
              ["saisie", "Saisie"],
              ["rapport", "Rapport"],
            ] as const
          ).map(([k, l]) => (
            <Button key={k} size="sm" variant={tab === k ? "default" : "ghost"} aria-pressed={tab === k} onClick={() => setTab(k)} className="h-7 rounded-full px-3.5">
              {l}
            </Button>
          ))}
        </div>
        <Button onClick={() => saveM.mutate()} disabled={!dirty || saveM.isPending} className="bg-brand-red text-white hover:bg-brand-red-strong">
          {saveM.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Save aria-hidden="true" />}
          {dirty ? "Enregistrer" : "Enregistré"}
        </Button>
      </div>

      {tab === "saisie" ? (
        <>
          <div className="rounded-xl border bg-card p-4 shadow-sm">
            <h3 className="mb-3 font-semibold">Vérification bande casier</h3>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field id={`${p}-ach`} label="Achemineur" value={v.achemineur} maxLength={40} onChange={(e) => set("achemineur", e.target.value)} />
              <Field id={`${p}-agent`} label="Agent en charge" value={v.agent} maxLength={40} onChange={(e) => set("agent", e.target.value)} />
              <Pick id={`${p}-bande`} label="Bande à refaire" value={v.bande} options={BANDE} onChange={(x) => set("bande", x)} />
              <Pick id={`${p}-dir`} label="Directoire à refaire et réimprimer" value={v.directoire} options={DIRECTOIRE} onChange={(x) => set("directoire", x)} />
              <Pick id={`${p}-br`} label="Brouillon casier – régulière" value={v.brouillonReg} options={ETATS} onChange={(x) => set("brouillonReg", x)} />
              <Pick id={`${p}-b1000`} label="Brouillon casier – route 1000" value={v.brouillon1000} options={ETATS} onChange={(x) => set("brouillon1000", x)} />
              <Pick id={`${p}-vr`} label="Validation / impression – régulière" value={v.validReg} options={ETATS} onChange={(x) => set("validReg", x)} />
              <Pick id={`${p}-v1000`} label="Validation / impression – route 1000" value={v.valid1000} options={ETATS} onChange={(x) => set("valid1000", x)} />
              <div className="grid gap-1.5">
                <Field id={`${p}-date`} label="Date effectuée" type="date" value={v.dateEffectue} onChange={(e) => set("dateEffectue", e.target.value)} />
                <Check id={`${p}-audit`} label="Audit" checked={v.audit} onChange={(x) => set("audit", x)} />
              </div>
              <fieldset className="grid gap-2 sm:col-span-1 lg:col-span-3">
                <legend className="mb-1 text-sm font-medium">Avant la vérification</legend>
                <div className="flex flex-wrap gap-x-6 gap-y-2">
                  {AVANT.map(([k, l]) => (
                    <Check key={k} id={`${p}-${k}`} label={l} checked={v[k]} onChange={(x) => set(k, x)} />
                  ))}
                </div>
              </fieldset>
              <div className="grid gap-1.5 sm:col-span-2 lg:col-span-4">
                <Label htmlFor={`${p}-notes`}>Commentaires / notes</Label>
                <Textarea id={`${p}-notes`} rows={2} value={v.notes} onChange={(e) => set("notes", e.target.value)} />
              </div>
            </div>
          </div>

          <div className="rounded-xl border bg-card shadow-sm">
            <div className="grid gap-4 p-4 sm:grid-cols-3 lg:grid-cols-6">
              <h3 className="font-semibold sm:col-span-3 lg:col-span-6">Feuille détail</h3>
              <Field id={`${p}-dd`} label="Date" type="date" value={v.dateDetail} onChange={(e) => set("dateDetail", e.target.value)} />
              <Field id={`${p}-la`} label="LA" value={v.la} maxLength={30} onChange={(e) => set("la", e.target.value)} />
              <Field id={`${p}-pied`} label="À pied" value={v.aPied} maxLength={30} onChange={(e) => set("aPied", e.target.value)} />
              <Pick id={`${p}-cas`} label="Casier" value={v.casier} options={CASIERS} onChange={(x) => set("casier", x)} />
              <Field id={`${p}-fmt`} label="Format du casier" value={v.formatCasier} maxLength={40} onChange={(e) => set("formatCasier", e.target.value)} />
              <Pick id={`${p}-c1000`} label="Casier 1000" value={v.casier1000} options={["Oui", "Non"]} onChange={(x) => set("casier1000", x)} />
            </div>

            <div className="overflow-x-auto border-t">
              <table className="w-full border-collapse text-sm">
                <caption className="sr-only">Adresses à corriger pour la route {route.name}, {v.corrections.length} lignes</caption>
                <thead>
                  <tr className="border-b bg-muted/40 text-left text-xs">
                    <th scope="col" rowSpan={2} className="px-2 py-2 font-semibold">Nom de rue</th>
                    <th scope="col" rowSpan={2} className="px-2 py-2 font-semibold">Adresse</th>
                    <th scope="col" rowSpan={2} className="px-2 py-2 font-semibold">Type de PDR</th>
                    <th scope="col" rowSpan={2} className="px-2 py-2 font-semibold">Vacant</th>
                    <th scope="colgroup" colSpan={2} className="px-2 pt-2 text-center font-semibold">Manquant au</th>
                    <th scope="col" rowSpan={2} className="px-2 py-2 font-semibold">Notes additionnelles</th>
                    <th scope="colgroup" colSpan={3} className="px-2 pt-2 text-center font-semibold">Correctif</th>
                    <th scope="col" rowSpan={2} className="px-2 py-2"><span className="sr-only">Actions</span></th>
                  </tr>
                  <tr className="border-b bg-muted/40 text-xs">
                    {["Casier", "GIA", "Existe", "N’existe pas", "OK"].map((h) => (
                      <th key={h} scope="col" className="px-2 pb-2 text-center font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {v.corrections.length === 0 && (
                    <tr>
                      <td colSpan={11} className="p-6 text-center text-muted-foreground">Aucune adresse à corriger.</td>
                    </tr>
                  )}
                  {v.corrections.map((c, i) => {
                    const lbl = `ligne ${i + 1}`;
                    return (
                      <tr key={c.id} className="align-top">
                        <td className="px-1.5 py-1.5"><Input aria-label={`Nom de rue, ${lbl}`} value={c.rue} maxLength={80} onChange={(e) => setCorr(c.id, { rue: e.target.value })} className="h-8 min-w-36" /></td>
                        <td className="px-1.5 py-1.5"><Input aria-label={`Adresse, ${lbl}`} value={c.adresse} maxLength={40} onChange={(e) => setCorr(c.id, { adresse: e.target.value })} className="h-8 w-28" /></td>
                        <td className="px-1.5 py-1.5"><Input aria-label={`Type de PDR, ${lbl}`} value={c.typePdr} maxLength={10} onChange={(e) => setCorr(c.id, { typePdr: e.target.value })} className="h-8 w-16" /></td>
                        <td className="px-1.5 py-1.5"><Input aria-label={`Vacant, ${lbl}`} value={c.vacant} maxLength={10} onChange={(e) => setCorr(c.id, { vacant: e.target.value })} className="h-8 w-16" /></td>
                        <td className="px-1.5 py-2.5 text-center"><Checkbox aria-label={`Manquant au casier, ${lbl}`} checked={c.manqueCasier} onCheckedChange={(x) => setCorr(c.id, { manqueCasier: !!x })} /></td>
                        <td className="px-1.5 py-2.5 text-center"><Checkbox aria-label={`Manquant au GIA, ${lbl}`} checked={c.manqueGia} onCheckedChange={(x) => setCorr(c.id, { manqueGia: !!x })} /></td>
                        <td className="px-1.5 py-1.5"><Textarea aria-label={`Notes additionnelles, ${lbl}`} rows={1} value={c.note} onChange={(e) => setCorr(c.id, { note: e.target.value })} className="min-h-8 min-w-56 py-1" /></td>
                        <td className="px-1.5 py-2.5 text-center"><Checkbox aria-label={`Correctif existe, ${lbl}`} checked={c.existe} onCheckedChange={(x) => setCorr(c.id, { existe: !!x })} /></td>
                        <td className="px-1.5 py-2.5 text-center"><Checkbox aria-label={`Correctif n’existe pas, ${lbl}`} checked={c.nexistePas} onCheckedChange={(x) => setCorr(c.id, { nexistePas: !!x })} /></td>
                        <td className="px-1.5 py-2.5 text-center"><Checkbox aria-label={`Correctif OK, ${lbl}`} checked={c.ok} onCheckedChange={(x) => setCorr(c.id, { ok: !!x })} /></td>
                        <td className="px-1.5 py-1.5">
                          <Button size="icon" variant="ghost" className="size-8" aria-label={`Supprimer la ${lbl}`} onClick={() => setV((x) => ({ ...x, corrections: x.corrections.filter((y) => y.id !== c.id) }))}>
                            <Trash2 aria-hidden="true" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="border-t px-4 py-3">
              <Button variant="outline" size="sm" onClick={() => setV((x) => ({ ...x, corrections: [...x.corrections, emptyCorrection()] }))}>
                <Plus aria-hidden="true" /> Ajouter une adresse
              </Button>
            </div>

            <fieldset className="border-t p-4">
              <legend className="sr-only">Points à vérifier</legend>
              <ul className="grid gap-2 lg:grid-cols-2">
                {CHECKLIST.map((item, i) => {
                  const c = v.checklist[item] ?? { ok: false, note: "" };
                  return (
                    <li key={item} className="flex items-center gap-3">
                      <Checkbox id={`${p}-cl${i}`} checked={c.ok} onCheckedChange={(x) => setCheck(item, { ok: !!x })} />
                      <Label htmlFor={`${p}-cl${i}`} className="w-52 shrink-0 font-normal">{item}</Label>
                      <Input aria-label={`Note : ${item}`} value={c.note} maxLength={200} onChange={(e) => setCheck(item, { note: e.target.value })} className="h-8" />
                    </li>
                  );
                })}
              </ul>
            </fieldset>
          </div>
        </>
      ) : (
        <div className="rounded-xl border bg-card shadow-sm">
          <div className="no-print flex flex-wrap items-center gap-3 border-b px-4 py-3">
            <Button variant="outline" onClick={() => window.print()}>
              <Printer aria-hidden="true" /> Imprimer le rapport
            </Button>
            {dirty && <p className="text-sm text-amber-800 dark:text-amber-300">Modifications non enregistrées incluses dans ce rapport.</p>}
          </div>
          <div className="print-area mx-auto flex max-w-4xl flex-col gap-5 bg-background p-8 text-foreground">
            <header className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-foreground pb-3">
              <div>
                <p className="text-sm font-medium">Rapport de vérification bande casier</p>
                <p className="text-2xl font-bold">Route {route.name}</p>
              </div>
              <dl className="grid grid-cols-[auto_auto] gap-x-3 text-sm">
                <dt className="font-medium">Dépôt</dt>
                <dd>{depotCode ? `${depotCode} – ${depot}` : depot}</dd>
                <dt className="font-medium">Date</dt>
                <dd>{fmtDate(v.dateDetail || today)}</dd>
                {route.horaire && (
                  <>
                    <dt className="font-medium">Horaire</dt>
                    <dd>{route.horaire}</dd>
                  </>
                )}
              </dl>
            </header>

            <section aria-labelledby="r-etat">
              <h3 id="r-etat" className="mb-2 font-semibold">État de la vérification</h3>
              <dl className="grid gap-x-6 sm:grid-cols-2">
                {statusRows.map(([k, val]) => (
                  <div key={k} className="flex justify-between gap-3 border-b py-1 text-sm">
                    <dt>{k}</dt>
                    <dd className="font-medium">{val}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-2 text-sm">
                <span className="font-medium">Casier :</span> {v.casier || "—"} · <span className="font-medium">Format :</span> {v.formatCasier || "—"} ·{" "}
                <span className="font-medium">Casier 1000 :</span> {v.casier1000 || "—"} · <span className="font-medium">LA :</span> {v.la || "—"} ·{" "}
                <span className="font-medium">À pied :</span> {v.aPied || "—"}
              </p>
            </section>

            <section aria-labelledby="r-chg">
              <h3 id="r-chg" className="mb-2 font-semibold">Changements apportés ({corrections.length})</h3>
              {corrections.length === 0 ? (
                <p className="text-sm">Aucune adresse corrigée.</p>
              ) : (
                <table className="w-full border-collapse text-sm">
                  <caption className="sr-only">Adresses corrigées sur la route {route.name}</caption>
                  <thead>
                    <tr className="border-b-2 border-foreground text-left">
                      <th scope="col" className="py-1 pr-2">Rue</th>
                      <th scope="col" className="py-1 pr-2">Adresse</th>
                      <th scope="col" className="py-1 pr-2">PDR</th>
                      <th scope="col" className="py-1 pr-2">Vacant</th>
                      <th scope="col" className="py-1 pr-2">Manquant au</th>
                      <th scope="col" className="py-1 pr-2">Changement / notes</th>
                      <th scope="col" className="py-1">Correctif</th>
                    </tr>
                  </thead>
                  <tbody>
                    {corrections.map((c) => (
                      <tr key={c.id} className="border-b align-top">
                        <td className="py-1 pr-2">{c.rue}</td>
                        <td className="py-1 pr-2 tabular-nums">{c.adresse}</td>
                        <td className="py-1 pr-2">{c.typePdr}</td>
                        <td className="py-1 pr-2">{c.vacant}</td>
                        <td className="py-1 pr-2">{[c.manqueCasier && "Casier", c.manqueGia && "GIA"].filter(Boolean).join(", ") || "—"}</td>
                        <td className="py-1 pr-2 whitespace-pre-wrap">{c.note}</td>
                        <td className="py-1">{[c.existe && "Existe", c.nexistePas && "N’existe pas", c.ok && "OK"].filter(Boolean).join(", ") || "À faire"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            {v.notes.trim() && (
              <section aria-labelledby="r-notes">
                <h3 id="r-notes" className="mb-1 font-semibold">Commentaires</h3>
                <p className="whitespace-pre-wrap text-sm">{v.notes}</p>
              </section>
            )}

            <section aria-labelledby="r-cl">
              <h3 id="r-cl" className="mb-2 font-semibold">Points vérifiés</h3>
              <ul className="grid gap-x-6 text-sm sm:grid-cols-2">
                {CHECKLIST.map((item) => {
                  const c = v.checklist[item];
                  return (
                    <li key={item} className="flex gap-2 border-b py-1">
                      <span className={cn("w-10 shrink-0 font-semibold", !c?.ok && "font-normal")}>{c?.ok ? "✓ Oui" : "☐"}</span>
                      <span>
                        {item}
                        {c?.note ? ` — ${c.note}` : ""}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>

            <footer className="mt-6 grid grid-cols-2 gap-10 text-sm">
              <div className="border-t border-foreground pt-1">Agent : {v.agent}</div>
              <div className="border-t border-foreground pt-1">Signature</div>
            </footer>
          </div>
        </div>
      )}
    </section>
  );
}
