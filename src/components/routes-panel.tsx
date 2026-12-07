import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock, Loader2, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ConnectorErrorState } from "@/components/states";
import { PHASES } from "@/lib/nro-data";
import { SaveMismatchError } from "@/lib/nro-store";
import {
  STATUTS,
  createHoraire,
  createRoute,
  deleteHoraire,
  deleteRoute,
  fetchRoutes,
  naturalSort,
  setStep,
  updateRoute,
  type RouteRec,
  type RoutesData,
  type Statut,
} from "@/lib/nro-routes";
import { cn } from "@/lib/utils";

/** Étapes suivies par route : les éléments de l’étape A (pré-préparation). */
const PREP = PHASES.find((p) => p.key === "A")!;
const STEPS = PREP.tasks.flatMap((t) =>
  t.subs?.length ? t.subs.map((s) => ({ code: s.code, title: s.title })) : [{ code: t.code, title: t.title }],
);
const STEP_CODES = STEPS.map((s) => s.code);
const NONE = "__aucun";
const EMPTY: RoutesData = { routes: [], horaires: [] };

const errMsg = (e: unknown) =>
  e instanceof SaveMismatchError ? e.message : "L’enregistrement dans Firebase a échoué. Réessayez.";
const doneCount = (r: RouteRec) => STEP_CODES.filter((c) => r.done.includes(c)).length;
const isComplete = (r: RouteRec) => doneCount(r) === STEP_CODES.length;

type View = "all" | "todo" | "done";
type StatFilter = "all" | Statut;

export function RoutesPanel({ reorgId, depot }: { reorgId: string; depot: string }) {
  const qc = useQueryClient();
  const key = ["nro", "routes", reorgId] as const;
  const wKey = ["nro", "routes-w", reorgId] as const;
  const q = useQuery({ queryKey: key, queryFn: () => fetchRoutes(reorgId), staleTime: 30_000 });
  const data = q.data ?? EMPTY;

  const [view, setView] = useState<View>("all");
  const [stat, setStat] = useState<StatFilter>("all");
  const [toDelete, setToDelete] = useState<RouteRec | null>(null);

  const settle = () => {
    if (qc.isMutating({ mutationKey: wKey }) <= 1) void qc.invalidateQueries({ queryKey: key });
  };
  const patchCache = (fn: (d: RoutesData) => RoutesData) =>
    qc.setQueryData<RoutesData>(key, (d) => fn(d ?? EMPTY));

  /* ----- écritures ----- */

  const addRoutesM = useMutation({
    mutationKey: wKey,
    retry: false,
    mutationFn: async (v: { names: string[]; horaire: string; statut: Statut | "" }) => {
      let n = 0;
      for (const name of v.names) {
        await createRoute(reorgId, { name, horaire: v.horaire, statut: v.statut });
        n++;
      }
      return n;
    },
    onSuccess: (n) => toast.success(n > 1 ? `${n} routes ajoutées` : "Route ajoutée"),
    onError: (e) => toast.error(errMsg(e)),
    onSettled: settle,
  });

  const horaireM = useMutation({
    mutationKey: wKey,
    retry: false,
    mutationFn: (label: string) => createHoraire(reorgId, label),
    onSuccess: () => toast.success("Horaire ajouté"),
    onError: (e) => toast.error(errMsg(e)),
    onSettled: settle,
  });

  const deleteM = useMutation({
    mutationKey: wKey,
    retry: false,
    mutationFn: (v: { id: string; kind: "route" | "horaire" }) =>
      v.kind === "route" ? deleteRoute(reorgId, v.id) : deleteHoraire(reorgId, v.id),
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<RoutesData>(key);
      patchCache((d) => ({
        routes: v.kind === "route" ? d.routes.filter((r) => r.id !== v.id) : d.routes,
        horaires: v.kind === "horaire" ? d.horaires.filter((h) => h.id !== v.id) : d.horaires,
      }));
      return { prev };
    },
    onSuccess: (_d, v) => toast.success(v.kind === "route" ? "Route supprimée" : "Horaire retiré"),
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);
      toast.error("La suppression a échoué. Réessayez.");
    },
    onSettled: settle,
  });

  /** Modifie des routes (optimiste). */
  const editM = useMutation({
    mutationKey: wKey,
    retry: false,
    mutationFn: async (v: {
      ids: string[];
      change: (r: RouteRec) => RouteRec;
      write: (id: string) => Promise<void>;
    }) => {
      await Promise.all(v.ids.map((id) => v.write(id)));
    },
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<RoutesData>(key);
      patchCache((d) => ({ ...d, routes: d.routes.map((r) => (v.ids.includes(r.id) ? v.change(r) : r)) }));
      return { prev };
    },
    onError: (e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);
      toast.error(errMsg(e));
    },
    onSettled: settle,
  });

  const toggle = (ids: string[], code: string, on: boolean) =>
    editM.mutate({
      ids,
      write: (id) => setStep(reorgId, id, [code], on),
      change: (r) => ({
        ...r,
        done: on ? (r.done.includes(code) ? r.done : [...r.done, code]) : r.done.filter((c) => c !== code),
      }),
    });
  const setAllSteps = (id: string, on: boolean) =>
    editM.mutate({
      ids: [id],
      write: (rid) => setStep(reorgId, rid, STEP_CODES, on),
      change: (r) => ({ ...r, done: on ? [...STEP_CODES] : [] }),
    });
  const setHoraire = (id: string, horaire: string) =>
    editM.mutate({ ids: [id], write: (rid) => updateRoute(reorgId, rid, { horaire }), change: (r) => ({ ...r, horaire }) });
  const setStatut = (id: string, statut: Statut) =>
    editM.mutate({ ids: [id], write: (rid) => updateRoute(reorgId, rid, { statut }), change: (r) => ({ ...r, statut }) });

  /* ----- calculs ----- */

  const routes = data.routes;
  const stats = useMemo(() => {
    const complete = routes.filter(isComplete).length;
    const tp = routes.filter((r) => r.statut === "Temps plein").length;
    const tpa = routes.filter((r) => r.statut === "Temps partiel").length;
    const perStep = Object.fromEntries(STEP_CODES.map((c) => [c, routes.filter((r) => r.done.includes(c)).length]));
    return { complete, tp, tpa, perStep };
  }, [routes]);

  const shown = routes.filter(
    (r) =>
      (stat === "all" || r.statut === stat) &&
      (view === "all" || (view === "done" ? isComplete(r) : !isComplete(r))),
  );
  const horaireLabels = data.horaires.map((h) => h.label);

  if (q.isPending) {
    return (
      <div role="status" aria-label="Chargement des routes" className="flex flex-col gap-4">
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }
  if (q.isError && !q.data) {
    return (
      <ConnectorErrorState
        error={q.error}
        connector="Firebase"
        action={<Button onClick={() => void q.refetch()}>Réessayer</Button>}
      />
    );
  }

  return (
    <section id="etape" tabIndex={-1} aria-labelledby="routes-titre" className="flex flex-col gap-4 outline-none">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
        <h2 id="routes-titre" className="text-lg font-semibold">
          Routes du bureau
        </h2>
        <dl className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          {(
            [
              ["Routes", routes.length],
              ["Temps plein", stats.tp],
              ["Temps partiel", stats.tpa],
              ["Pré-préparation complète", `${stats.complete}/${routes.length}`],
            ] as const
          ).map(([k, v]) => (
            <div key={k} className="flex items-baseline gap-1.5">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="font-semibold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <HorairesCard
          horaires={data.horaires}
          used={(label) => routes.filter((r) => r.horaire === label).length}
          adding={horaireM.isPending}
          onAdd={(label) => {
            if (horaireLabels.some((h) => h.toLowerCase() === label.toLowerCase())) {
              toast.error("Cet horaire existe déjà.");
              return false;
            }
            horaireM.mutate(label);
            return true;
          }}
          onRemove={(id) => deleteM.mutate({ id, kind: "horaire" })}
        />
        <AddRoutesCard
          depot={depot}
          horaires={horaireLabels}
          pending={addRoutesM.isPending}
          existing={routes.map((r) => r.name)}
          onAdd={(v) => addRoutesM.mutate(v)}
        />
      </div>

      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
          <h3 className="mr-2 font-semibold">Pré-préparation par route</h3>
          <div role="group" aria-label="Filtrer par avancement" className="flex gap-0.5 rounded-full bg-muted p-1">
            {(
              [
                ["all", "Toutes"],
                ["todo", "Incomplètes"],
                ["done", "Complètes"],
              ] as const
            ).map(([k, l]) => (
              <Button
                key={k}
                size="sm"
                variant={view === k ? "default" : "ghost"}
                aria-pressed={view === k}
                onClick={() => setView(k)}
                className="h-7 rounded-full px-3.5"
              >
                {l}
              </Button>
            ))}
          </div>
          <div role="group" aria-label="Filtrer par statut" className="flex gap-0.5 rounded-full bg-muted p-1">
            {(
              [
                ["all", "Tous statuts"],
                ["Temps plein", "Temps plein"],
                ["Temps partiel", "Temps partiel"],
              ] as const
            ).map(([k, l]) => (
              <Button
                key={k}
                size="sm"
                variant={stat === k ? "default" : "ghost"}
                aria-pressed={stat === k}
                onClick={() => setStat(k)}
                className="h-7 rounded-full px-3.5"
              >
                {l}
              </Button>
            ))}
          </div>
          {q.isFetching && <Loader2 className="ml-auto size-4 animate-spin text-muted-foreground" aria-label="Actualisation" />}
        </div>

        {routes.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">Aucune route pour ce bureau.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <caption className="sr-only">
                Étapes de pré-préparation (A) faites pour chaque route, {shown.length} routes affichées
              </caption>
              <thead>
                <tr className="border-b bg-muted/40 text-left">
                  <th scope="col" className="sticky left-0 z-10 bg-muted px-3 py-2 font-semibold">
                    Route
                  </th>
                  <th scope="col" className="px-2 py-2 font-semibold">
                    Horaire
                  </th>
                  <th scope="col" className="px-2 py-2 font-semibold">
                    Statut
                  </th>
                  {STEPS.map((s) => (
                    <th key={s.code} scope="col" className="px-1 py-2 text-center font-mono text-xs font-semibold" title={s.title}>
                      <abbr title={s.title} className="no-underline">
                        {s.code}
                      </abbr>
                      <span className="sr-only"> {s.title}</span>
                    </th>
                  ))}
                  <th scope="col" className="px-3 py-2 font-semibold">
                    Avancement
                  </th>
                  <th scope="col" className="px-2 py-2">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
                <tr className="border-b text-xs">
                  <th scope="row" colSpan={3} className="sticky left-0 z-10 bg-card px-3 py-1.5 text-left font-medium">
                    Toutes les routes affichées
                  </th>
                  {STEPS.map((s) => {
                    const all = shown.length > 0 && shown.every((r) => r.done.includes(s.code));
                    return (
                      <td key={s.code} className="px-1 py-1.5 text-center">
                        <Checkbox
                          checked={all}
                          disabled={shown.length === 0}
                          aria-label={`${s.code} ${s.title} : cocher pour toutes les routes affichées`}
                          onCheckedChange={(v) =>
                            toggle(
                              shown.filter((r) => r.done.includes(s.code) !== !!v).map((r) => r.id),
                              s.code,
                              !!v,
                            )
                          }
                        />
                        <div className="mt-0.5 tabular-nums text-muted-foreground">
                          {stats.perStep[s.code]}/{routes.length}
                        </div>
                      </td>
                    );
                  })}
                  <td colSpan={2} />
                </tr>
              </thead>
              <tbody className="divide-y">
                {shown.length === 0 && (
                  <tr>
                    <td colSpan={STEPS.length + 5} className="p-6 text-center text-muted-foreground">
                      Aucune route ne correspond.
                    </td>
                  </tr>
                )}
                {shown.map((r) => {
                  const n = doneCount(r);
                  const complete = n === STEP_CODES.length;
                  const opts = r.horaire && !horaireLabels.includes(r.horaire) ? [...horaireLabels, r.horaire] : horaireLabels;
                  return (
                    <tr key={r.id} className={cn("hover:bg-muted/40", complete && "bg-green-50 dark:bg-green-950/40")}>
                      <th scope="row" className={cn("sticky left-0 z-10 px-3 py-1.5 text-left font-semibold", complete ? "bg-green-50 dark:bg-green-950" : "bg-card")}>
                        {r.name}
                      </th>
                      <td className="px-2 py-1.5">
                        <Select
                          value={r.horaire || NONE}
                          onValueChange={(v) => setHoraire(r.id, v === NONE ? "" : v)}
                        >
                          <SelectTrigger size="sm" className="h-8 w-40" aria-label={`Horaire de la route ${r.name}`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={NONE}>Aucun horaire</SelectItem>
                            {opts.map((h) => (
                              <SelectItem key={h} value={h}>
                                {h}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </td>
                      <td className="px-2 py-1.5">
                        <Select
                          value={r.statut || NONE}
                          onValueChange={(v) => v !== NONE && setStatut(r.id, v as Statut)}
                        >
                          <SelectTrigger size="sm" className="h-8 w-36" aria-label={`Statut de la route ${r.name}`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {!r.statut && (
                              <SelectItem value={NONE} disabled>
                                À préciser
                              </SelectItem>
                            )}
                            {STATUTS.map((s) => (
                              <SelectItem key={s} value={s}>
                                {s}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </td>
                      {STEPS.map((s) => (
                        <td key={s.code} className="px-1 py-1.5 text-center">
                          <Checkbox
                            checked={r.done.includes(s.code)}
                            aria-label={`Route ${r.name} : ${s.code} ${s.title}`}
                            onCheckedChange={(v) => toggle([r.id], s.code, !!v)}
                          />
                        </td>
                      ))}
                      <td className="px-3 py-1.5">
                        <div className="flex items-center gap-2 whitespace-nowrap">
                          {complete ? (
                            <CheckCircle2 className="size-4 text-green-700 dark:text-green-400" aria-hidden="true" />
                          ) : (
                            <Clock className="size-4 text-muted-foreground" aria-hidden="true" />
                          )}
                          <span className="font-semibold tabular-nums">
                            {n}/{STEP_CODES.length}
                          </span>
                          <span className="text-xs">{complete ? "Complète" : "Incomplète"}</span>
                        </div>
                      </td>
                      <td className="px-2 py-1.5">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            size="xs"
                            variant="ghost"
                            onClick={() => setAllSteps(r.id, !complete)}
                            aria-label={complete ? `Tout décocher pour la route ${r.name}` : `Tout cocher pour la route ${r.name}`}
                          >
                            {complete ? "Tout décocher" : "Tout cocher"}
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="size-8"
                            aria-label={`Supprimer la route ${r.name}`}
                            onClick={() => setToDelete(r)}
                          >
                            <Trash2 aria-hidden="true" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <details className="border-t px-4 py-3 text-sm">
          <summary className="cursor-pointer font-medium">Légende des étapes A</summary>
          <ul className="mt-2 grid gap-1 sm:grid-cols-2">
            {STEPS.map((s) => (
              <li key={s.code} className="flex gap-2">
                <span className="w-14 shrink-0 font-mono text-xs font-semibold">{s.code}</span>
                <span>{s.title}</span>
              </li>
            ))}
          </ul>
        </details>
      </div>

      <AlertDialog open={!!toDelete} onOpenChange={(v) => !v && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer la route {toDelete?.name} ?</AlertDialogTitle>
            <AlertDialogDescription>
              La route et son suivi de pré-préparation seront supprimés pour toute l’équipe pour toute l’équipe.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={() => toDelete && deleteM.mutate({ id: toDelete.id, kind: "route" })}>
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

/* ---------------- Horaires ---------------- */

function HorairesCard({
  horaires,
  used,
  adding,
  onAdd,
  onRemove,
}: {
  horaires: { id: string; label: string }[];
  used: (label: string) => number;
  adding: boolean;
  onAdd: (label: string) => boolean;
  onRemove: (id: string) => void;
}) {
  const [label, setLabel] = useState("");
  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <h3 className="font-semibold">
        Choix d’horaires <span className="text-sm font-normal text-muted-foreground">({horaires.length})</span>
      </h3>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const v = label.trim();
          if (v && onAdd(v)) setLabel("");
        }}
      >
        <Label htmlFor="h-new" className="sr-only">
          Nouvel horaire
        </Label>
        <Input
          id="h-new"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="ex. 07:30 – 15:30"
          maxLength={255}
        />
        <Button type="submit" variant="outline" disabled={adding || !label.trim()}>
          {adding ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Plus aria-hidden="true" />} Ajouter
        </Button>
      </form>
      {horaires.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Horaires du bureau">
          {horaires.map((h) => {
            const n = used(h.label);
            return (
              <li key={h.id} className="flex items-center gap-1.5 rounded-full border bg-background py-1 pl-3 pr-1 text-sm">
                <Clock className="size-3.5 text-muted-foreground" aria-hidden="true" />
                <span className="font-medium">{h.label}</span>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {n} route{n > 1 ? "s" : ""}
                </span>
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-6 rounded-full"
                  aria-label={`Retirer l’horaire ${h.label}`}
                  onClick={() => onRemove(h.id)}
                >
                  <X aria-hidden="true" />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* ---------------- Ajout de routes ---------------- */

function AddRoutesCard({
  depot,
  horaires,
  existing,
  pending,
  onAdd,
}: {
  depot: string;
  horaires: string[];
  existing: string[];
  pending: boolean;
  onAdd: (v: { names: string[]; horaire: string; statut: Statut | "" }) => void;
}) {
  const [text, setText] = useState("");
  const [horaire, setHoraire] = useState(NONE);
  const [statut, setStatut] = useState<Statut>("Temps plein");
  const [error, setError] = useState("");

  const parse = () => {
    const seen = new Set(existing.map((x) => x.toLowerCase()));
    const names: string[] = [];
    const dupes: string[] = [];
    for (const raw of text.split(/[\n,;]+/)) {
      const n = raw.trim();
      if (!n) continue;
      if (n.length > 255) continue;
      if (seen.has(n.toLowerCase())) {
        dupes.push(n);
        continue;
      }
      seen.add(n.toLowerCase());
      names.push(n);
    }
    return { names: names.sort(naturalSort), dupes };
  };

  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <h3 className="font-semibold">Ajouter des routes à {depot}</h3>
      <form
        className="mt-3 grid gap-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const { names, dupes } = parse();
          if (!names.length) {
            setError(dupes.length ? `Déjà présentes : ${dupes.join(", ")}` : "Entrez au moins un numéro de route.");
            return;
          }
          setError(dupes.length ? `Ignorées (déjà présentes) : ${dupes.join(", ")}` : "");
          onAdd({ names, horaire: horaire === NONE ? "" : horaire, statut });
          setText("");
        }}
      >
        <div className="grid gap-1.5 sm:col-span-2">
          <Label htmlFor="r-names">Numéros de route (séparés par des virgules ou des retours à la ligne)</Label>
          <Textarea
            id="r-names"
            rows={2}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="101, 102, 103"
            aria-invalid={!!error && !text.trim()}
            aria-describedby={error ? "r-error" : undefined}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="r-horaire">Horaire</Label>
          <Select value={horaire} onValueChange={setHoraire}>
            <SelectTrigger id="r-horaire" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Aucun horaire</SelectItem>
              {horaires.map((h) => (
                <SelectItem key={h} value={h}>
                  {h}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="r-statut">Statut</Label>
          <Select value={statut} onValueChange={(v) => setStatut(v as Statut)}>
            <SelectTrigger id="r-statut" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUTS.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-3 sm:col-span-2">
          <Button type="submit" disabled={pending} className="bg-brand-red text-white hover:bg-brand-red-strong">
            {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Plus aria-hidden="true" />} Ajouter les routes
          </Button>
          <p id="r-error" role="status" className="text-sm text-red-700 dark:text-red-400">
            {error}
          </p>
        </div>
      </form>
    </div>
  );
}
