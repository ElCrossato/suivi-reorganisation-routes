import { Fragment, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ClipboardCheck, Clock, Loader2, Plus, Trash2, X } from "lucide-react";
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
import { PHASES, type PhaseDef } from "@/lib/nro-data";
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
import { RouteVerif } from "@/components/route-verif";
import { deleteVerif, fetchVerifs, summary, type VerifRow } from "@/lib/nro-verif";

/* ---------------- Étapes suivies par route : phases A à D (jusqu’à l’évaluation) ---------------- */

interface Step {
  code: string;
  title: string;
  task: string;
}
interface TrackedPhase {
  key: string;
  name: string;
  tasks: { code: string; title: string; steps: Step[] }[];
  steps: Step[];
  codes: string[];
}

const TRACKED_KEYS = ["A", "B", "C", "D"];
const TRACKED: TrackedPhase[] = PHASES.filter((p) => TRACKED_KEYS.includes(p.key)).map((p: PhaseDef) => {
  const tasks = p.tasks.map((t) => ({
    code: t.code,
    title: t.title,
    steps: t.subs?.length
      ? t.subs.map((s) => ({ code: s.code, title: s.title, task: t.code }))
      : [{ code: t.code, title: t.title, task: t.code }],
  }));
  const steps = tasks.flatMap((t) => t.steps);
  return { key: p.key, name: p.name, tasks, steps, codes: steps.map((s) => s.code) };
});

const NONE = "__aucun";
const ALL = "__toutes";
const EMPTY: RoutesData = { routes: [], horaires: [] };

const errMsg = (e: unknown) =>
  e instanceof SaveMismatchError ? e.message : "L’enregistrement dans Firebase a échoué. Réessayez.";
const countIn = (r: RouteRec, codes: string[]) => codes.filter((c) => r.done.includes(c)).length;

type View = "all" | "todo" | "done";
type StatFilter = "all" | Statut;
export type RoutesMode = "routes" | "suivi";

export function RoutesPanel({
  reorgId,
  depot,
  depotCode = "",
  mode,
  phaseNA = [],
}: {
  reorgId: string;
  depot: string;
  depotCode?: string;
  mode: RoutesMode;
  phaseNA?: string[];
}) {
  const qc = useQueryClient();
  const key = ["nro", "routes", reorgId] as const;
  const wKey = ["nro", "routes-w", reorgId] as const;
  const q = useQuery({ queryKey: key, queryFn: () => fetchRoutes(reorgId), staleTime: 30_000 });
  const data = q.data ?? EMPTY;

  const phases = useMemo(() => TRACKED.filter((p) => !phaseNA.includes(p.key)), [phaseNA]);
  const allCodes = useMemo(() => phases.flatMap((p) => p.codes), [phases]);

  const [phaseKey, setPhaseKey] = useState<string>("");
  const [taskCode, setTaskCode] = useState<string>(ALL);
  const [view, setView] = useState<View>("all");
  const [stat, setStat] = useState<StatFilter>("all");
  const [toDelete, setToDelete] = useState<RouteRec | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const vKey = ["nro", "verifs", reorgId] as const;
  const vq = useQuery({ queryKey: vKey, queryFn: () => fetchVerifs(reorgId), staleTime: 30_000 });
  const verifs: Record<string, VerifRow> = vq.data ?? {};

  const phase = phases.find((p) => p.key === phaseKey) ?? phases[0];
  const task = phase?.tasks.find((t) => t.code === taskCode);
  const colTasks = phase ? (task ? [task] : phase.tasks) : [];
  const cols = colTasks.flatMap((t) => t.steps);
  const colCodes = cols.map((s) => s.code);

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
    mutationFn: async (v: { id: string; kind: "route" | "horaire" }) => {
      if (v.kind === "horaire") return deleteHoraire(reorgId, v.id);
      await deleteRoute(reorgId, v.id);
      if (qc.getQueryData<Record<string, VerifRow>>(vKey)?.[v.id]) {
        await deleteVerif(reorgId, v.id);
        void qc.invalidateQueries({ queryKey: vKey });
      }
    },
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

  /** Coche / décoche une ou plusieurs étapes pour une ou plusieurs routes. */
  const setSteps = (ids: string[], codes: string[], on: boolean) => {
    if (!ids.length || !codes.length) return;
    editM.mutate({
      ids,
      write: (id) => setStep(reorgId, id, codes, on),
      change: (r) => ({
        ...r,
        done: on ? Array.from(new Set([...r.done, ...codes])) : r.done.filter((c) => !codes.includes(c)),
      }),
    });
  };
  const setHoraire = (id: string, horaire: string) =>
    editM.mutate({ ids: [id], write: (rid) => updateRoute(reorgId, rid, { horaire }), change: (r) => ({ ...r, horaire }) });
  const setStatut = (id: string, statut: Statut) =>
    editM.mutate({ ids: [id], write: (rid) => updateRoute(reorgId, rid, { statut }), change: (r) => ({ ...r, statut }) });

  /* ----- calculs ----- */

  const routes = data.routes;
  const isDone = (r: RouteRec, codes: string[]) => codes.length > 0 && countIn(r, codes) === codes.length;
  const stats = useMemo(() => {
    const tp = routes.filter((r) => r.statut === "Temps plein").length;
    const tpa = routes.filter((r) => r.statut === "Temps partiel").length;
    const allDone = routes.filter((r) => allCodes.length > 0 && countIn(r, allCodes) === allCodes.length).length;
    const perPhase = Object.fromEntries(
      phases.map((p) => [p.key, routes.filter((r) => countIn(r, p.codes) === p.codes.length).length]),
    );
    return { tp, tpa, allDone, perPhase };
  }, [routes, phases, allCodes]);

  const shown = routes.filter(
    (r) =>
      (stat === "all" || r.statut === stat) &&
      (view === "all" || (view === "done" ? isDone(r, colCodes) : !isDone(r, colCodes))),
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

  const filters = (
    <>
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
    </>
  );

  const deleteDialog = (
    <AlertDialog open={!!toDelete} onOpenChange={(v) => !v && setToDelete(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Supprimer la route {toDelete?.name} ?</AlertDialogTitle>
          <AlertDialogDescription>
            La route et tout son suivi d’étapes seront supprimés pour toute l’équipe.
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
  );

  /* ================= Onglet « Routes et horaires » ================= */
  if (mode === "routes") {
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
                ["Suivi complet (A à D)", `${stats.allDone}/${routes.length}`],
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
            <h3 className="mr-2 font-semibold">Liste des routes</h3>
            {filters}
          </div>
          {routes.length === 0 ? (
            <p className="p-8 text-center text-sm text-muted-foreground">Aucune route pour ce bureau.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <caption className="sr-only">Routes du bureau, horaire, statut et avancement par phase</caption>
                <thead>
                  <tr className="border-b bg-muted/40 text-left">
                    <th scope="col" className="px-3 py-2 font-semibold">Route</th>
                    <th scope="col" className="px-2 py-2 font-semibold">Horaire</th>
                    <th scope="col" className="px-2 py-2 font-semibold">Statut</th>
                    {phases.map((p) => (
                      <th key={p.key} scope="col" className="px-2 py-2 text-center font-semibold">
                        <abbr title={p.name} className="no-underline">{p.key}</abbr>
                        <span className="sr-only"> {p.name}</span>
                      </th>
                    ))}
                    <th scope="col" className="px-3 py-2 font-semibold">Total</th>
                    <th scope="col" className="px-2 py-2">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {routes
                    .filter(
                      (r) =>
                        (stat === "all" || r.statut === stat) &&
                        (view === "all" || (view === "done" ? isDone(r, allCodes) : !isDone(r, allCodes))),
                    )
                    .map((r) => {
                      const opts =
                        r.horaire && !horaireLabels.includes(r.horaire) ? [...horaireLabels, r.horaire] : horaireLabels;
                      const n = countIn(r, allCodes);
                      const complete = n === allCodes.length && allCodes.length > 0;
                      return (
                        <tr key={r.id} className={cn("hover:bg-muted/40", complete && "bg-green-50 dark:bg-green-950/40")}>
                          <th scope="row" className="px-3 py-1.5 text-left font-semibold">{r.name}</th>
                          <td className="px-2 py-1.5">
                            <Select value={r.horaire || NONE} onValueChange={(v) => setHoraire(r.id, v === NONE ? "" : v)}>
                              <SelectTrigger size="sm" className="h-8 w-40" aria-label={`Horaire de la route ${r.name}`}>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value={NONE}>Aucun horaire</SelectItem>
                                {opts.map((h) => (
                                  <SelectItem key={h} value={h}>{h}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </td>
                          <td className="px-2 py-1.5">
                            <Select value={r.statut || NONE} onValueChange={(v) => v !== NONE && setStatut(r.id, v as Statut)}>
                              <SelectTrigger size="sm" className="h-8 w-36" aria-label={`Statut de la route ${r.name}`}>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {!r.statut && (
                                  <SelectItem value={NONE} disabled>À préciser</SelectItem>
                                )}
                                {STATUTS.map((s) => (
                                  <SelectItem key={s} value={s}>{s}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </td>
                          {phases.map((p) => {
                            const c = countIn(r, p.codes);
                            const ok = c === p.codes.length;
                            return (
                              <td key={p.key} className="px-2 py-1.5 text-center tabular-nums">
                                <span className={cn("text-xs", ok ? "font-semibold text-green-700 dark:text-green-400" : "text-muted-foreground")}>
                                  {ok ? "✓" : `${c}/${p.codes.length}`}
                                </span>
                                <span className="sr-only">{ok ? " complète" : ""}</span>
                              </td>
                            );
                          })}
                          <td className="px-3 py-1.5">
                            <div className="flex items-center gap-2 whitespace-nowrap">
                              {complete ? (
                                <CheckCircle2 className="size-4 text-green-700 dark:text-green-400" aria-hidden="true" />
                              ) : (
                                <Clock className="size-4 text-muted-foreground" aria-hidden="true" />
                              )}
                              <span className="font-semibold tabular-nums">
                                {allCodes.length ? Math.round((n / allCodes.length) * 100) : 0} %
                              </span>
                            </div>
                          </td>
                          <td className="px-2 py-1.5 text-right">
                            <Button
                              size="icon"
                              variant="ghost"
                              className="size-8"
                              aria-label={`Supprimer la route ${r.name}`}
                              onClick={() => setToDelete(r)}
                            >
                              <Trash2 aria-hidden="true" />
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          )}
          <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">
            Les étapes se cochent route par route dans l’onglet « Suivi par route ».
          </p>
        </div>
        {deleteDialog}
      </section>
    );
  }

  /* ================= Vérification bande casier d’une route ================= */
  const opened = openId !== null ? routes.find((r) => r.id === openId) : undefined;
  if (mode === "suivi" && opened) {
    if (vq.isPending) return <Skeleton role="status" aria-label="Chargement de la vérification" className="h-96 w-full" />;
    if (vq.isError && !vq.data) {
      return (
        <ConnectorErrorState
          error={vq.error}
          connector="Firebase"
          action={<Button onClick={() => void vq.refetch()}>Réessayer</Button>}
        />
      );
    }
    return (
      <RouteVerif
        key={opened.id}
        reorgId={reorgId}
        depot={depot}
        depotCode={depotCode}
        route={opened}
        existing={verifs[opened.id]}
        onClose={() => setOpenId(null)}
      />
    );
  }

  /* ================= Onglet « Suivi par route » ================= */
  if (!phase) {
    return (
      <p className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
        Les phases A à D sont toutes marquées « non applicable » pour cette réorganisation.
      </p>
    );
  }
  if (routes.length === 0) {
    return (
      <p className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
        Aucune route pour ce bureau. Ajoutez-les d’abord dans l’onglet « Routes et horaires ».
      </p>
    );
  }

  return (
    <section id="etape" tabIndex={-1} aria-labelledby="suivi-titre" className="flex flex-col gap-4 outline-none">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
        <h2 id="suivi-titre" className="text-lg font-semibold">
          Suivi des étapes par route
        </h2>
        <p className="text-sm text-muted-foreground">
          Phases A à D (jusqu’à l’évaluation) · {stats.allDone}/{routes.length} routes complètes
        </p>
      </div>

      <nav aria-label="Phases" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {phases.map((p) => {
          const active = p.key === phase.key;
          const n = stats.perPhase[p.key] ?? 0;
          return (
            <button
              key={p.key}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setPhaseKey(p.key);
                setTaskCode(ALL);
              }}
              className={cn(
                "flex items-center gap-3 rounded-xl border bg-card px-3 py-2.5 text-left shadow-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                active ? "border-primary ring-2 ring-primary/30" : "hover:bg-muted/50",
              )}
            >
              <span
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-lg text-base font-bold",
                  active ? "bg-primary text-primary-foreground" : "bg-muted",
                )}
              >
                {p.key}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{p.name}</span>
                <span className="block text-xs text-muted-foreground tabular-nums">
                  {n}/{routes.length} routes complètes · {p.codes.length} étapes
                </span>
              </span>
            </button>
          );
        })}
      </nav>

      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
          <h3 className="mr-2 font-semibold">
            {phase.key} · {phase.name}
          </h3>
          <Select value={task ? task.code : ALL} onValueChange={setTaskCode}>
            <SelectTrigger size="sm" className="h-8 w-56" aria-label="Tâche affichée">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Toutes les tâches ({phase.codes.length} étapes)</SelectItem>
              {phase.tasks.map((t) => (
                <SelectItem key={t.code} value={t.code}>
                  {t.code} — {t.title.length > 48 ? t.title.slice(0, 47) + "…" : t.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {filters}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">
              Étapes de la phase {phase.key} {phase.name} faites pour chaque route, {shown.length} routes affichées
            </caption>
            <thead>
              <tr className="border-b bg-muted/60 text-xs">
                <td className="sticky left-0 z-10 bg-muted" />
                {colTasks.map((t) => (
                  <th
                    key={t.code}
                    scope="colgroup"
                    colSpan={t.steps.length}
                    title={t.title}
                    className="border-l px-1 py-1 text-center font-mono font-semibold"
                  >
                    {t.code}
                  </th>
                ))}
                <td colSpan={3} className="border-l" />
              </tr>
              <tr className="border-b bg-muted/40 text-left">
                <th scope="col" className="sticky left-0 z-10 bg-muted px-3 py-2 font-semibold">
                  Route
                </th>
                {cols.map((s, i) => (
                  <th
                    key={s.code}
                    scope="col"
                    className={cn(
                      "px-1 py-2 text-center font-mono text-[11px] font-semibold whitespace-nowrap",
                      (i === 0 || cols[i - 1].task !== s.task) && "border-l",
                    )}
                    title={s.title}
                  >
                    <abbr title={s.title} className="no-underline">
                      {s.code === s.task ? s.code : s.code.slice(s.task.length + 1)}
                    </abbr>
                    <span className="sr-only"> {s.code} {s.title}</span>
                  </th>
                ))}
                <th scope="col" className="border-l px-3 py-2 font-semibold">
                  Avancement
                </th>
                <th scope="col" className="px-2 py-2 font-semibold whitespace-nowrap">
                  Vérif. bande casier
                </th>
                <th scope="col" className="px-2 py-2">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
              <tr className="border-b text-xs">
                <th scope="row" className="sticky left-0 z-10 bg-card px-3 py-1.5 text-left font-medium whitespace-nowrap">
                  Toutes les routes affichées
                </th>
                {cols.map((s, i) => {
                  const all = shown.length > 0 && shown.every((r) => r.done.includes(s.code));
                  const n = routes.filter((r) => r.done.includes(s.code)).length;
                  return (
                    <td
                      key={s.code}
                      className={cn("px-1 py-1.5 text-center", (i === 0 || cols[i - 1].task !== s.task) && "border-l")}
                    >
                      <Checkbox
                        checked={all}
                        disabled={shown.length === 0}
                        aria-label={`${s.code} ${s.title} : cocher pour toutes les routes affichées`}
                        onCheckedChange={(v) =>
                          setSteps(
                            shown.filter((r) => r.done.includes(s.code) !== !!v).map((r) => r.id),
                            [s.code],
                            !!v,
                          )
                        }
                      />
                      <div className="mt-0.5 tabular-nums text-muted-foreground">
                        {n}/{routes.length}
                      </div>
                    </td>
                  );
                })}
                <td colSpan={3} className="border-l" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {shown.length === 0 && (
                <tr>
                  <td colSpan={cols.length + 4} className="p-6 text-center text-muted-foreground">
                    Aucune route ne correspond.
                  </td>
                </tr>
              )}
              {shown.map((r) => {
                const n = countIn(r, colCodes);
                const complete = n === colCodes.length;
                return (
                  <tr key={r.id} className={cn("hover:bg-muted/40", complete && "bg-green-50 dark:bg-green-950/40")}>
                    <th
                      scope="row"
                      className={cn(
                        "sticky left-0 z-10 px-3 py-1.5 text-left whitespace-nowrap",
                        complete ? "bg-green-50 dark:bg-green-950" : "bg-card",
                      )}
                    >
                      <span className="font-semibold">{r.name}</span>
                      {(r.statut || r.horaire) && (
                        <span className="block text-[11px] font-normal text-muted-foreground">
                          {[r.statut, r.horaire].filter(Boolean).join(" · ")}
                        </span>
                      )}
                    </th>
                    {cols.map((s, i) => (
                      <td
                        key={s.code}
                        className={cn("px-1 py-1.5 text-center", (i === 0 || cols[i - 1].task !== s.task) && "border-l")}
                      >
                        <Checkbox
                          checked={r.done.includes(s.code)}
                          aria-label={`Route ${r.name} : ${s.code} ${s.title}`}
                          onCheckedChange={(v) => setSteps([r.id], [s.code], !!v)}
                        />
                      </td>
                    ))}
                    <td className="border-l px-3 py-1.5">
                      <div className="flex items-center gap-2 whitespace-nowrap">
                        {complete ? (
                          <CheckCircle2 className="size-4 text-green-700 dark:text-green-400" aria-hidden="true" />
                        ) : (
                          <Clock className="size-4 text-muted-foreground" aria-hidden="true" />
                        )}
                        <span className="font-semibold tabular-nums">
                          {n}/{colCodes.length}
                        </span>
                      </div>
                    </td>
                    <td className="px-2 py-1.5">
                      {(() => {
                        const sm = summary(verifs[r.id]?.data);
                        return (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 whitespace-nowrap"
                            onClick={() => setOpenId(r.id)}
                            aria-label={`Vérification bande casier de la route ${r.name}`}
                          >
                            <ClipboardCheck aria-hidden="true" />
                            {vq.isPending
                              ? "…"
                              : !sm
                                ? "Commencer"
                                : sm.corrections === 0
                                  ? "Aucun changement"
                                  : `${sm.corrections} changement${sm.corrections > 1 ? "s" : ""}${sm.ouvertes ? ` · ${sm.ouvertes} à faire` : ""}`}
                          </Button>
                        );
                      })()}
                    </td>
                    <td className="px-2 py-1.5">
                      <Button
                        size="xs"
                        variant="ghost"
                        onClick={() => setSteps([r.id], colCodes, !complete)}
                        aria-label={complete ? `Tout décocher pour la route ${r.name}` : `Tout cocher pour la route ${r.name}`}
                      >
                        {complete ? "Tout décocher" : "Tout cocher"}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <details className="border-t px-4 py-3 text-sm">
          <summary className="cursor-pointer font-medium">Légende des étapes {phase.key}</summary>
          <div className="mt-2 flex flex-col gap-3">
            {colTasks.map((t) => (
              <Fragment key={t.code}>
                <div>
                  <p className="font-semibold">
                    <span className="font-mono">{t.code}</span> — {t.title}
                  </p>
                  {t.steps.length > 1 || t.steps[0].code !== t.code ? (
                    <ul className="mt-1 grid gap-1 pl-4 sm:grid-cols-2">
                      {t.steps.map((s) => (
                        <li key={s.code} className="flex gap-2">
                          <span className="w-16 shrink-0 font-mono text-xs font-semibold">{s.code}</span>
                          <span>{s.title}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </Fragment>
            ))}
          </div>
        </details>
      </div>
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
