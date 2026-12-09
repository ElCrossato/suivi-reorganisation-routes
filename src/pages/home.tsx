import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  ChevronDown,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Progress as ProgressBar } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { ConnectorErrorState, EmptyState } from "@/components/states";
import { PHASES, REORG_TYPES, leafCodes, type PhaseDef, type TaskDef } from "@/lib/nro-data";
import {
  SaveMismatchError,
  createReorg,
  deleteReorg,
  fetchProgress,
  fetchReorgs,
  saveNote,
  setItemState,
  updateReorg,
  type ItemState,
  type Progress,
  type Reorg,
} from "@/lib/nro-store";
import { cn } from "@/lib/utils";
import { safeUrl } from "@/lib/safe-url";
import { docsForCode, docsForPhase, type NroDoc } from "@/lib/nro-docs";
import { RoutesPanel } from "@/components/routes-panel";

/* ---------------- Modèle ---------------- */

type ItemMap = Progress["items"];
const EMPTY_PROGRESS: Progress = { items: {}, notes: {} };
const PREF_KEY = "suivi-nro-active";
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const blankReorg = (): Omit<Reorg, "id"> => ({
  depot: "",
  depotCode: "",
  type: REORG_TYPES[0],
  agent: "",
  chef: "",
  kickoff: "",
  volumeStart: "",
  implementation: "",
  phaseNA: [],
});
const CONNECTOR = "Firebase";
const saveErrorMessage = (e: unknown) =>
  e instanceof SaveMismatchError ? e.message : "L’enregistrement dans Firebase a échoué. Réessayez.";

/* ---------------- Calculs ---------------- */

interface Count {
  done: number;
  total: number;
  pct: number;
}
function count(codes: string[], items: ItemMap): Count {
  let done = 0;
  let total = 0;
  for (const c of codes) {
    const it = items[c];
    if (it?.state === "na") continue;
    total++;
    if (it?.state === "done") done++;
  }
  return { done, total, pct: total === 0 ? 100 : Math.round((done / total) * 100) };
}
const phaseCodes = (p: PhaseDef) => p.tasks.flatMap(leafCodes);
const isChef = (title: string, chef?: boolean) => chef || /\(chef\)|^Le Chef/i.test(title);

type Status = "done" | "active" | "todo" | "na";
const statusOf = (c: Count, na = false): Status =>
  na ? "na" : c.total > 0 && c.done === c.total ? "done" : c.done > 0 ? "active" : c.total === 0 ? "done" : "todo";

const TONE: Record<Status, { label: string; badge: string; dot: string; stroke: string }> = {
  done: {
    label: "Terminée",
    badge: "bg-green-100 text-green-900 dark:bg-green-950 dark:text-green-200",
    dot: "bg-green-700",
    stroke: "stroke-green-700 dark:stroke-green-500",
  },
  active: {
    label: "En cours",
    badge: "bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-200",
    dot: "bg-blue-700",
    stroke: "stroke-blue-700 dark:stroke-blue-400",
  },
  todo: {
    label: "À faire",
    badge: "bg-muted text-foreground",
    dot: "bg-gray-500",
    stroke: "stroke-gray-400",
  },
  na: {
    label: "Non applicable",
    badge: "bg-muted text-foreground",
    dot: "bg-gray-400",
    stroke: "stroke-gray-300 dark:stroke-gray-600",
  },
};

function StatusBadge({ s }: { s: Status }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium", TONE[s].badge)}>
      <span className={cn("size-1.5 rounded-full", TONE[s].dot)} aria-hidden="true" />
      {TONE[s].label}
    </span>
  );
}

function Ring({ pct, status, size = 60, label }: { pct: number; status: Status; size?: number; label: string }) {
  const r = size / 2 - 5;
  const c = 2 * Math.PI * r;
  const v = status === "na" ? 0 : pct;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} className="fill-card stroke-border" strokeWidth={5} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        strokeWidth={5}
        strokeLinecap="round"
        className={cn("transition-[stroke-dashoffset] duration-500", TONE[status].stroke)}
        strokeDasharray={c}
        strokeDashoffset={c * (1 - v / 100)}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text x="50%" y="42%" dominantBaseline="central" textAnchor="middle" className="fill-foreground text-[15px] font-bold">
        {label}
      </text>
      <text x="50%" y="66%" dominantBaseline="central" textAnchor="middle" className="fill-foreground text-[10px] tabular-nums">
        {status === "na" ? "N/A" : `${pct}%`}
      </text>
    </svg>
  );
}

const fmtDate = (d: string) =>
  d ? new Date(d + "T12:00:00").toLocaleDateString("fr-CA", { day: "numeric", month: "short", year: "numeric" }) : "—";

/* ---------------- Page ---------------- */

type Filter = "all" | "todo" | "done";

export function HomePage() {
  const qc = useQueryClient();
  const reorgsQ = useQuery({ queryKey: ["nro", "reorgs"], queryFn: fetchReorgs, staleTime: 30_000 });
  const [activeId, setActiveId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(PREF_KEY) || null;
    } catch {
      return null;
    }
  });
  const reorgs = reorgsQ.data ?? [];
  const reorg = reorgs.find((r) => r.id === activeId) ?? reorgs[0];

  useEffect(() => {
    try {
      if (reorg) localStorage.setItem(PREF_KEY, reorg.id);
    } catch {
      /* préférence non enregistrée */
    }
  }, [reorg]);

  const [sheet, setSheet] = useState<"closed" | "create" | "edit">("closed");
  const [routesFor, setRoutesFor] = useState<string | null>(null);

  const createM = useMutation({
    mutationFn: createReorg,
    retry: false,
    onSuccess: (r) => {
      setActiveId(r.id);
      setRoutesFor(r.id);
      toast.success(`« ${r.depot} » créée`);
      setSheet("closed");
    },
    onError: (e) => toast.error(saveErrorMessage(e)),
    onSettled: () => qc.invalidateQueries({ queryKey: ["nro", "reorgs"] }),
  });

  if (reorgsQ.isPending) {
    return (
      <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-5" role="status" aria-label="Chargement">
        <Skeleton className="h-9 w-80" />
        <Skeleton className="h-36 w-full" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }
  if (reorgsQ.isError) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <ConnectorErrorState
          error={reorgsQ.error}
          connector={CONNECTOR}
          action={<Button onClick={() => void reorgsQ.refetch()}>Réessayer</Button>}
        />
      </div>
    );
  }

  const sheetEl = (
    <ReorgSheet
      mode={sheet}
      onClose={() => setSheet("closed")}
      reorg={sheet === "edit" ? reorg : undefined}
      pending={createM.isPending}
      onCreate={(f) => createM.mutate(f)}
    />
  );

  if (!reorg) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <EmptyState
          title="Aucune réorganisation"
          description="Créez votre première réorganisation pour suivre les étapes A à G."
          action={
            <Button onClick={() => setSheet("create")}>
              <Plus aria-hidden="true" /> Nouvelle réorganisation
            </Button>
          }
        />
        {sheetEl}
      </div>
    );
  }

  return (
    <>
      <ReorgView
        key={reorg.id}
        reorg={reorg}
        reorgs={reorgs}
        onSelect={setActiveId}
        onNew={() => setSheet("create")}
        onEdit={() => setSheet("edit")}
        startOnRoutes={routesFor === reorg.id}
        refreshing={reorgsQ.isFetching}
        onRefresh={() => void qc.invalidateQueries({ queryKey: ["nro"] })}
      />
      {sheetEl}
    </>
  );
}

function ReorgView({
  reorg,
  reorgs,
  onSelect,
  onNew,
  onEdit,
  startOnRoutes,
  refreshing,
  onRefresh,
}: {
  reorg: Reorg;
  reorgs: Reorg[];
  onSelect: (id: string) => void;
  onNew: () => void;
  onEdit: () => void;
  startOnRoutes: boolean;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const qc = useQueryClient();
  const progKey = ["nro", "progress", reorg.id] as const;
  const progQ = useQuery({ queryKey: progKey, queryFn: () => fetchProgress(reorg.id), staleTime: 30_000 });
  const progress = progQ.data ?? EMPTY_PROGRESS;

  const [phaseKey, setPhaseKey] = useState<string>("");
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [mainView, setMainView] = useState<"etapes" | "routes" | "suivi">(startOnRoutes ? "routes" : "etapes");
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<Set<string>>(new Set());

  const markBusy = (codes: string[], on: boolean) =>
    setBusy((b) => {
      const n = new Set(b);
      codes.forEach((c) => (on ? n.add(c) : n.delete(c)));
      return n;
    });

  /* écriture de l’état d’éléments (optimiste) */
  const itemsM = useMutation({
    retry: false,
    mutationKey: ["nro", "items", reorg.id],
    mutationFn: async (changes: ItemChange[]) => {
      // L’état existant est capturé AVANT la mise à jour optimiste : sinon la
      // valeur optimiste (rowId -1) ferait croire que tout est déjà enregistré.
      for (const ch of changes) {
        await setItemState(reorg.id, ch.code, ch.state, ch.existing);
      }
    },
    onMutate: async (changes) => {
      await qc.cancelQueries({ queryKey: progKey });
      const prev = qc.getQueryData<Progress>(progKey);
      markBusy(
        changes.map((c) => c.code),
        true,
      );
      qc.setQueryData<Progress>(progKey, (p) => {
        const base = p ?? EMPTY_PROGRESS;
        const items = { ...base.items };
        for (const ch of changes) {
          if (ch.state) items[ch.code] = { rowId: items[ch.code]?.rowId ?? -1, state: ch.state, date: today() };
          else delete items[ch.code];
        }
        return { ...base, items };
      });
      return { prev };
    },
    onError: (e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(progKey, ctx.prev);
      toast.error(saveErrorMessage(e));
    },
    onSettled: (_d, _e, changes) => {
      markBusy(
        changes.map((c) => c.code),
        false,
      );
      // Ne relire Firebase qu’après la dernière écriture en cours, pour éviter
      // qu’une relecture intermédiaire n’efface des cases cochées entre-temps.
      if (qc.isMutating({ mutationKey: ["nro", "items", reorg.id] }) <= 1) {
        void qc.invalidateQueries({ queryKey: progKey });
      }
    },
  });

  const noteM = useMutation({
    retry: false,
    mutationFn: ({ code, text }: { code: string; text: string }) =>
      saveNote(reorg.id, code, text, (qc.getQueryData<Progress>(progKey) ?? progress).notes[code]),
    onSuccess: () => toast.success("Note enregistrée"),
    onError: (e) => toast.error(saveErrorMessage(e)),
    onSettled: () => qc.invalidateQueries({ queryKey: progKey }),
  });

  const reorgM = useMutation({
    retry: false,
    mutationFn: (changed: Partial<Omit<Reorg, "id">>) => updateReorg(reorg.id, changed),
    onMutate: async (changed) => {
      await qc.cancelQueries({ queryKey: ["nro", "reorgs"] });
      const prev = qc.getQueryData<Reorg[]>(["nro", "reorgs"]);
      qc.setQueryData<Reorg[]>(["nro", "reorgs"], (list) =>
        list?.map((r) => (r.id === reorg.id ? { ...r, ...changed } : r)),
      );
      return { prev };
    },
    onError: (e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(["nro", "reorgs"], ctx.prev);
      toast.error(saveErrorMessage(e));
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["nro", "reorgs"] }),
  });

  const deleteM = useMutation({
    retry: false,
    mutationFn: async () => {
      await deleteReorg(reorg.id);
    },
    onSuccess: () => toast.success("Réorganisation supprimée"),
    onError: () => toast.error("La suppression a échoué. Réessayez."),
    onSettled: () => qc.invalidateQueries({ queryKey: ["nro"] }),
  });

  const phaseNA = useMemo(() => new Set(reorg.phaseNA), [reorg.phaseNA]);

  /* progression */
  const stats = useMemo(() => {
    const per: Record<string, Count> = {};
    for (const p of PHASES) per[p.key] = count(phaseCodes(p), progress.items);
    const counted = PHASES.filter((p) => !p.followUp && !phaseNA.has(p.key));
    const overall = counted.length ? Math.round(counted.reduce((a, p) => a + per[p.key].pct, 0) / counted.length) : 0;
    const current = counted.find((p) => per[p.key].pct < 100);
    return { per, overall, counted, current };
  }, [progress.items, phaseNA]);

  const activeKey = phaseKey || stats.current?.key || "A";
  const phase = PHASES.find((p) => p.key === activeKey)!;
  const pStat = stats.per[phase.key];
  const pNA = phaseNA.has(phase.key);

  const nextTask = useMemo(() => {
    if (!stats.current) return null;
    for (const t of stats.current.tasks) {
      const pending = (t.subs?.length ? t.subs : [t]).find((x) => !progress.items[x.code]);
      if (pending) return { task: t, item: pending };
    }
    return null;
  }, [stats, progress.items]);

  const savedItem = (code: string) => {
    const it = progress.items[code];
    return it && it.rowId >= 0 ? it : undefined;
  };
  const setItem = (code: string, state: ItemState | null) =>
    itemsM.mutate([{ code, state, existing: savedItem(code) }]);
  const setMany = (codes: string[], state: "done" | null) => {
    const changes = codes
      .filter((c) => progress.items[c]?.state !== "na")
      .filter((c) => (state ? progress.items[c]?.state !== "done" : progress.items[c]?.state === "done"))
      .map((code) => ({ code, state, existing: savedItem(code) }));
    if (changes.length) itemsM.mutate(changes);
  };

  /* filtrage */
  const q = query.trim().toLowerCase();
  const visibleTasks = phase.tasks
    .map((t) => {
      const leaves = t.subs?.length ? t.subs : [{ code: t.code, title: t.title }];
      const match = (x: { code: string; title: string }) =>
        !q || x.code.toLowerCase().includes(q) || x.title.toLowerCase().includes(q) || t.title.toLowerCase().includes(q);
      const shown = leaves.filter((x) => {
        const st = progress.items[x.code]?.state;
        if (filter === "todo" && st) return false;
        if (filter === "done" && st !== "done") return false;
        return match(x);
      });
      return { t, shown };
    })
    .filter((x) => x.shown.length > 0);

  const exportJson = () => {
    const data = {
      reorganisation: reorg,
      avancement: Object.fromEntries(Object.entries(progress.items).map(([k, v]) => [k, { etat: v.state, date: v.date }])),
      notes: Object.fromEntries(Object.entries(progress.notes).map(([k, v]) => [k, v.text])),
      pourcentages: Object.fromEntries(PHASES.map((p) => [p.key, stats.per[p.key].pct])),
      global: stats.overall,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `reorganisation-${(reorg.depotCode || reorg.depot).replace(/[^\w-]+/g, "_")}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const counted = PHASES.filter((p) => !p.followUp);
  const follow = PHASES.filter((p) => p.followUp);

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-5">
      {/* ---------- En-tête ---------- */}
      <section aria-labelledby="reorg-titre" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Label htmlFor="reorg-select" className="sr-only">
            Réorganisation
          </Label>
          <Select value={String(reorg.id)} onValueChange={(v) => onSelect(v)}>
            <SelectTrigger id="reorg-select" className="w-64 rounded-full shadow-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {reorgs.map((r) => (
                <SelectItem key={r.id} value={String(r.id)}>
                  {r.depot}
                  {r.depotCode ? ` (${r.depotCode})` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            onClick={onNew}
            className="rounded-full bg-brand-red px-4 text-white shadow-md transition-all hover:-translate-y-0.5 hover:bg-brand-red-strong hover:shadow-lg focus-visible:ring-brand-red/50"
          >
            <Plus aria-hidden="true" /> Nouvelle réorganisation
          </Button>
          <div className="ml-auto flex gap-2">
            <Button variant="ghost" className="rounded-full" onClick={onRefresh} disabled={refreshing || progQ.isFetching}>
              <RefreshCw className={cn((refreshing || progQ.isFetching) && "animate-spin")} aria-hidden="true" /> Actualiser
            </Button>
            <Button variant="outline" className="rounded-full shadow-sm" onClick={onEdit}>
              <Pencil aria-hidden="true" /> Détails
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" className="rounded-full shadow-sm" aria-label="Plus d’actions">
                  <MoreHorizontal aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="rounded-xl p-1.5 shadow-xl">
                <DropdownMenuItem onSelect={exportJson} disabled={!progQ.data}>
                  <Download aria-hidden="true" /> Exporter le suivi (JSON)
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={() => setConfirmDelete(true)}>
                  <Trash2 aria-hidden="true" /> Supprimer cette réorganisation
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <div className="relative grid gap-4 overflow-hidden rounded-xl border bg-card p-5 pl-6 shadow-sm md:grid-cols-[1fr_auto]">
          <span className="absolute inset-y-0 left-0 w-1.5 bg-brand-blue" aria-hidden="true" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 id="reorg-titre" className="text-2xl font-semibold tracking-tight">
                {reorg.depot}
              </h1>
              {reorg.depotCode && <span className="rounded border px-1.5 py-0.5 font-mono text-xs">{reorg.depotCode}</span>}
              {reorg.type && <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">{reorg.type}</span>}
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-5">
              {(
                [
                  ["Agent", reorg.agent || "—", UserRound],
                  ["Chef", reorg.chef || "—", UserRound],
                  ["Lancement", fmtDate(reorg.kickoff), CalendarDays],
                  ["Mesure de volume", fmtDate(reorg.volumeStart), CalendarDays],
                  ["Mise en œuvre", fmtDate(reorg.implementation), CalendarDays],
                ] as const
              ).map(([k, v, I]) => (
                <div key={k}>
                  <dt className="flex items-center gap-1 text-xs text-muted-foreground">
                    <I className="size-3.5" aria-hidden="true" /> {k}
                  </dt>
                  <dd className="font-medium">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-sm">
              {!progQ.data ? null : stats.current ? (
                <>
                  <span className="font-semibold">
                    Vous êtes à l’étape {stats.current.key} — {stats.current.name}
                  </span>
                  {nextTask && (
                    <>
                      {" · "}Prochaine tâche : <span className="font-mono text-xs">{nextTask.item.code}</span>{" "}
                      {nextTask.item.title}
                    </>
                  )}
                </>
              ) : (
                <span className="font-semibold">Toutes les étapes A à F sont terminées — place au suivi (G).</span>
              )}
            </p>
          </div>
          <div className="flex flex-col items-start justify-center gap-2 md:items-end">
            <div className="text-5xl font-bold tabular-nums leading-none">{progQ.data ? `${stats.overall}%` : "…"}</div>
            <div className="text-xs text-muted-foreground">
              Avancement global · étapes {stats.counted.map((p) => p.key).join(", ")}
            </div>
            <ProgressBar value={stats.overall} className="h-2.5 w-56" aria-label={`Avancement global ${stats.overall} %`} />
          </div>
        </div>
      </section>

      <div role="group" aria-label="Affichage" className="flex w-fit gap-0.5 rounded-full bg-muted p-1">
        {(
          [
            ["etapes", "Étapes NRO"],
            ["routes", "Routes et horaires"],
            ["suivi", "Suivi par route"],
          ] as const
        ).map(([k, l]) => (
          <Button
            key={k}
            size="sm"
            variant={mainView === k ? "default" : "ghost"}
            aria-pressed={mainView === k}
            onClick={() => setMainView(k)}
            className={cn("h-8 rounded-full px-4", mainView === k ? "shadow-md" : "hover:bg-background")}
          >
            {l}
          </Button>
        ))}
      </div>

      {mainView !== "etapes" ? (
        <RoutesPanel reorgId={reorg.id} depot={reorg.depot} depotCode={reorg.depotCode} mode={mainView} phaseNA={reorg.phaseNA} />
      ) : progQ.isError && !progQ.data ? (
        <ConnectorErrorState
          error={progQ.error}
          connector={CONNECTOR}
          action={<Button onClick={() => void progQ.refetch()}>Réessayer</Button>}
        />
      ) : progQ.isPending ? (
        <div role="status" aria-label="Chargement de l’avancement" className="flex flex-col gap-4">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-80 w-full" />
        </div>
      ) : (
        <>
          {/* ---------- Parcours ---------- */}
          <section aria-labelledby="parcours" className="rounded-xl border bg-card p-4 shadow-sm">
            <h2 id="parcours" className="sr-only">
              Étapes de la réorganisation
            </h2>
            <div className="flex items-stretch gap-3 overflow-x-auto">
              <ol className="flex flex-1" role="tablist" aria-label="Étapes comptées dans le pourcentage">
                {counted.map((p, i) => {
                  const c = stats.per[p.key];
                  const na = phaseNA.has(p.key);
                  const prev = counted[i - 1];
                  const prevDone = i > 0 && (phaseNA.has(prev.key) || stats.per[prev.key].pct === 100);
                  return (
                    <li key={p.key} className="relative flex min-w-[112px] flex-1 flex-col items-center">
                      {i > 0 && (
                        <span
                          aria-hidden="true"
                          className={cn("absolute right-1/2 top-[38px] h-1 w-full", prevDone ? "bg-green-700" : "bg-border")}
                        />
                      )}
                      <PhaseButton
                        p={p}
                        c={c}
                        st={statusOf(c, na)}
                        sel={p.key === activeKey}
                        here={stats.current?.key === p.key}
                        onClick={() => setPhaseKey(p.key)}
                      />
                    </li>
                  );
                })}
              </ol>
              <div className="mx-1 w-px shrink-0 border-l border-dashed" aria-hidden="true" />
              <ol role="tablist" aria-label="Suivi après la réorganisation" className="flex">
                {follow.map((p) => (
                  <li key={p.key} className="flex min-w-[112px] flex-col items-center">
                    <PhaseButton
                      p={p}
                      c={stats.per[p.key]}
                      st={statusOf(stats.per[p.key])}
                      sel={p.key === activeKey}
                      here={false}
                      onClick={() => setPhaseKey(p.key)}
                      note="Suivi · hors %"
                    />
                  </li>
                ))}
              </ol>
            </div>
          </section>

          {/* ---------- Détail de l’étape ---------- */}
          <section id="etape" tabIndex={-1} aria-labelledby="etape-titre" className="overflow-hidden rounded-xl border bg-card shadow-sm outline-none">
            <div className="flex flex-wrap items-center gap-3 border-b p-4">
              <div className="flex size-10 items-center justify-center rounded-md bg-primary text-lg font-bold text-primary-foreground">
                {phase.key}
              </div>
              <div className="min-w-0">
                <h2 id="etape-titre" className="text-lg font-semibold leading-tight">
                  {phase.name}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {pStat.done}/{pStat.total} éléments faits
                  {phase.followUp ? " · ne compte pas dans le pourcentage global" : ""}
                </p>
              </div>
              <StatusBadge s={statusOf(pStat, pNA)} />
              <div className="ml-auto flex items-center gap-4">
                {!phase.followUp && (
                  <div className="flex items-center gap-2">
                    <Switch
                      id="phase-na"
                      checked={pNA}
                      disabled={reorgM.isPending}
                      onCheckedChange={(v) => {
                        const next = new Set(phaseNA);
                        if (v) next.add(phase.key);
                        else next.delete(phase.key);
                        reorgM.mutate({ phaseNA: PHASES.map((p) => p.key).filter((k) => next.has(k)) });
                      }}
                    />
                    <Label htmlFor="phase-na" className="text-sm">
                      Étape non applicable
                    </Label>
                  </div>
                )}
                <span className="text-3xl font-bold tabular-nums">{pNA ? "N/A" : `${pStat.pct}%`}</span>
              </div>
              <ProgressBar value={pNA ? 0 : pStat.pct} className="h-2 w-full" aria-label={`Avancement de l’étape ${phase.key}`} />
            </div>

            <PhaseDocs phase={phase.key} />

            <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
              <div role="group" aria-label="Filtrer" className="flex gap-0.5 rounded-full bg-muted p-1">
                {(
                  [
                    ["all", "Toutes"],
                    ["todo", "À faire"],
                    ["done", "Faites"],
                  ] as const
                ).map(([k, l]) => (
                  <Button
                    key={k}
                    size="sm"
                    variant={filter === k ? "default" : "ghost"}
                    aria-pressed={filter === k}
                    onClick={() => setFilter(k)}
                    className={cn("h-7 rounded-full px-3.5 transition-all", filter === k ? "shadow-md" : "hover:bg-background")}
                  >
                    {l}
                  </Button>
                ))}
              </div>
              <div className="relative ml-auto w-full sm:w-72">
                <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  aria-label="Rechercher une tâche"
                  placeholder="Rechercher (code ou titre)"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="rounded-full pl-8 shadow-sm"
                />
              </div>
            </div>

            <ul className={cn("divide-y", pNA && "opacity-60")}>
              {visibleTasks.length === 0 && (
                <li className="p-6 text-center text-sm text-muted-foreground">Aucune tâche ne correspond.</li>
              )}
              {visibleTasks.map(({ t, shown }) => (
                <TaskRow
                  key={t.code}
                  t={t}
                  shown={shown}
                  items={progress.items}
                  note={progress.notes[t.code]?.text ?? ""}
                  busy={busy}
                  open={open[t.code] ?? (!!q || filter !== "all" || nextTask?.task.code === t.code)}
                  onOpen={(v) => setOpen((o) => ({ ...o, [t.code]: v }))}
                  setItem={setItem}
                  setMany={setMany}
                  saveNote={(text) => noteM.mutate({ code: t.code, text })}
                />
              ))}
            </ul>
          </section>
        </>
      )}

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer « {reorg.depot} » ?</AlertDialogTitle>
            <AlertDialogDescription>
              La réorganisation, ses routes, son avancement et ses notes seront supprimés pour toute l’équipe.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteM.mutate()}>Supprimer</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/* ---------------- Composants ---------------- */

function PhaseButton({
  p,
  c,
  st,
  sel,
  here,
  onClick,
  note,
}: {
  p: PhaseDef;
  c: Count;
  st: Status;
  sel: boolean;
  here: boolean;
  onClick: () => void;
  note?: string;
}) {
  return (
    <button
      role="tab"
      aria-selected={sel}
      aria-controls="etape"
      aria-label={`Étape ${p.key} : ${p.name}, ${st === "na" ? "non applicable" : `${c.pct} %`}${note ? ", suivi hors pourcentage" : ""}`}
      onClick={onClick}
      className={cn(
        "relative z-10 flex w-full flex-col items-center gap-1.5 overflow-hidden rounded-xl px-2 pb-2 pt-3 outline-none transition-all focus-visible:ring-2 focus-visible:ring-ring",
        sel ? "bg-card shadow-lg ring-1 ring-border" : "hover:-translate-y-0.5 hover:bg-muted/70",
      )}
    >
      {sel && <span className="absolute inset-x-3 top-0 h-1 rounded-b-full bg-brand-red" aria-hidden="true" />}
      <span className={cn("rounded-full", sel && "ring-2 ring-primary ring-offset-2 ring-offset-card")}>
        <Ring pct={c.pct} status={st} label={p.key} />
      </span>
      <span className="line-clamp-2 text-center text-xs font-medium leading-snug">{p.name}</span>
      {here && (
        <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground">
          Vous êtes ici
        </span>
      )}
      {note && <span className="text-[10px] font-medium text-muted-foreground">{note}</span>}
    </button>
  );
}

function TaskRow({
  t,
  shown,
  items,
  note,
  busy,
  open,
  onOpen,
  setItem,
  setMany,
  saveNote,
}: {
  t: TaskDef;
  shown: { code: string; title: string }[];
  items: ItemMap;
  note: string;
  busy: Set<string>;
  open: boolean;
  onOpen: (v: boolean) => void;
  setItem: (code: string, s: ItemState | null) => void;
  setMany: (codes: string[], s: "done" | null) => void;
  saveNote: (v: string) => void;
}) {
  const codes = leafCodes(t);
  const c = count(codes, items);
  const st = statusOf(c);
  const hasSubs = !!t.subs?.length;

  if (!hasSubs) {
    return (
      <li className="px-4 py-3">
        <LeafRow code={t.code} title={t.title} chef={isChef(t.title, t.chef)} items={items} busy={busy} setItem={setItem} strong />
        <NoteField key={note} code={t.code} value={note} onSave={saveNote} />
      </li>
    );
  }

  return (
    <li>
      <Collapsible open={open} onOpenChange={onOpen}>
        <div className="flex items-center gap-3 px-4 py-3">
          <CollapsibleTrigger asChild>
            <button
              className="flex min-w-0 flex-1 items-center gap-3 rounded text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-expanded={open}
            >
              <ChevronDown className={cn("size-4 shrink-0 transition-transform", !open && "-rotate-90")} aria-hidden="true" />
              <span className="w-12 shrink-0 font-mono text-xs font-semibold">{t.code}</span>
              <span className="min-w-0 flex-1 truncate font-medium">{t.title}</span>
            </button>
          </CollapsibleTrigger>
          <DocLinks code={t.code} />
          {isChef(t.title, t.chef) && <ChefBadge />}
          <StatusBadge s={st} />
          <span className="hidden w-20 sm:block">
            <ProgressBar value={c.pct} className="h-1.5" aria-label={`${t.code} ${c.pct} %`} />
          </span>
          <span className="w-10 text-right text-sm font-semibold tabular-nums">{c.pct}%</span>
        </div>
        <CollapsibleContent>
          <div className="border-t bg-muted/30 px-4 py-3 pl-11">
            <div className="mb-2 flex items-center gap-2">
              <span className="text-xs text-muted-foreground">
                {c.done}/{c.total} sous-tâches
              </span>
              <Button size="xs" variant="outline" onClick={() => setMany(codes, "done")} className="ml-auto">
                Tout cocher
              </Button>
              <Button size="xs" variant="ghost" onClick={() => setMany(codes, null)}>
                Tout décocher
              </Button>
            </div>
            <ul className="divide-y divide-border">
              {shown.map((x) => (
                <li key={x.code} className="py-2">
                  <LeafRow code={x.code} title={x.title} chef={isChef(x.title)} items={items} busy={busy} setItem={setItem} />
                </li>
              ))}
            </ul>
            <NoteField key={note} code={t.code} value={note} onSave={saveNote} />
          </div>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

function ChefBadge() {
  return (
    <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-200">
      Chef
    </span>
  );
}

/* ---------------- Documents ---------------- */

const KIND_LABEL: Record<NroDoc["kind"], string> = { pdf: "PDF", excel: "Excel", word: "Word" };

function DocIcon({ kind, className }: { kind: NroDoc["kind"]; className?: string }) {
  const I = kind === "excel" ? FileSpreadsheet : FileText;
  const tone = kind === "pdf" ? "text-red-700 dark:text-red-400" : kind === "excel" ? "text-green-700 dark:text-green-400" : "text-blue-700 dark:text-blue-400";
  return <I className={cn("size-4 shrink-0", tone, className)} aria-hidden="true" />;
}

function DocAnchor({ d, className, children }: { d: NroDoc; className?: string; children: React.ReactNode }) {
  return (
    <a
      href={safeUrl(d.url) ?? "#"}
      target="_blank"
      rel="noopener noreferrer"
      title={d.file}
      aria-label={`Ouvrir ${d.label} (${KIND_LABEL[d.kind]}${d.macros ? ", avec macros" : ""}) dans un nouvel onglet`}
      className={className}
    >
      {children}
    </a>
  );
}

/** Pastilles compactes à côté d'une tâche. */
function DocLinks({ code }: { code: string }) {
  const docs = docsForCode(code);
  if (!docs.length) return null;
  return (
    <span className="flex shrink-0 items-center gap-1">
      {docs.map((d) => (
        <DocAnchor
          key={d.id}
          d={d}
          className="grid size-7 place-items-center rounded-full border bg-card shadow-sm outline-none transition-all hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring"
        >
          <DocIcon kind={d.kind} />
        </DocAnchor>
      ))}
    </span>
  );
}

function PhaseDocs({ phase }: { phase: string }) {
  const entries = docsForPhase(phase);
  const [open, setOpen] = useState(true);
  if (!entries.length) return null;
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="border-b bg-muted/40">
      <CollapsibleTrigger asChild>
        <button
          className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          aria-expanded={open}
        >
          <FolderOpen className="size-4 text-brand-blue dark:text-blue-300" aria-hidden="true" />
          Documents de l’étape
          <span className="rounded-full bg-brand-blue px-2 py-0.5 text-[11px] font-semibold text-white">{entries.length}</span>
          <ChevronDown className={cn("ml-auto size-4 transition-transform", !open && "-rotate-90")} aria-hidden="true" />
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul className="grid gap-2 px-4 pb-3 sm:grid-cols-2 lg:grid-cols-3">
          {entries.map(({ doc: d, code }) => (
            <li key={`${d.id}-${code ?? "g"}`}>
              <DocAnchor
                d={d}
                className="group flex h-full items-center gap-3 rounded-xl border bg-card p-2.5 shadow-sm outline-none transition-all hover:-translate-y-0.5 hover:border-brand-blue/40 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted">
                  <DocIcon kind={d.kind} className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-sm font-medium leading-snug">{d.label}</span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <span className="font-mono font-semibold text-foreground">{code ?? "Général"}</span>
                    <span aria-hidden="true">·</span>
                    {KIND_LABEL[d.kind]}
                    {d.macros && " · macros"}
                  </span>
                </span>
                <ExternalLink className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" aria-hidden="true" />
              </DocAnchor>
            </li>
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
}

type ItemChange = { code: string; state: ItemState | null; existing: Progress["items"][string] | undefined };

function LeafRow({
  code,
  title,
  chef,
  items,
  busy,
  setItem,
  strong,
}: {
  code: string;
  title: string;
  chef: boolean;
  items: ItemMap;
  busy: Set<string>;
  setItem: (code: string, s: ItemState | null) => void;
  strong?: boolean;
}) {
  const it = items[code];
  const id = `chk-${code}`;
  const saving = busy.has(code);
  return (
    <div className="flex items-center gap-3">
      <Checkbox
        id={id}
        checked={it?.state === "done"}
        disabled={it?.state === "na" || saving}
        onCheckedChange={(v) => setItem(code, v === true ? "done" : null)}
      />
      <span className={cn("w-16 shrink-0 font-mono text-xs", strong && "font-semibold")}>{code}</span>
      <label
        htmlFor={id}
        className={cn(
          "min-w-0 flex-1 cursor-pointer text-sm",
          strong && "font-medium",
          it?.state === "done" && "line-through decoration-2",
          it?.state === "na" && "italic",
        )}
      >
        {title}
      </label>
      <DocLinks code={code} />
      {saving && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Enregistrement" />}
      {chef && <ChefBadge />}
      {it?.state === "done" && <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{fmtDate(it.date)}</span>}
      <Button
        size="xs"
        variant={it?.state === "na" ? "secondary" : "ghost"}
        aria-pressed={it?.state === "na"}
        aria-label={`${code} non applicable`}
        disabled={saving}
        onClick={() => setItem(code, it?.state === "na" ? null : "na")}
      >
        N/A
      </Button>
    </div>
  );
}

function NoteField({ code, value, onSave }: { code: string; value: string; onSave: (v: string) => void }) {
  const [show, setShow] = useState(!!value);
  const [text, setText] = useState(value);
  if (!show)
    return (
      <Button size="xs" variant="ghost" className="mt-1 text-muted-foreground" onClick={() => setShow(true)}>
        <Plus aria-hidden="true" /> Note
      </Button>
    );
  const dirty = text.trim() !== value.trim();
  return (
    <div className="mt-2 flex flex-col gap-1.5">
      <Label htmlFor={`note-${code}`} className="sr-only">
        Note pour {code}
      </Label>
      <Textarea
        id={`note-${code}`}
        value={text}
        placeholder={`Note pour ${code}`}
        onChange={(e) => setText(e.target.value)}
        rows={2}
        className="text-sm"
      />
      {dirty && (
        <div className="flex gap-2">
          <Button size="xs" onClick={() => onSave(text)}>
            Enregistrer la note
          </Button>
          <Button size="xs" variant="ghost" onClick={() => setText(value)}>
            Annuler
          </Button>
        </div>
      )}
    </div>
  );
}

function ReorgSheet({
  mode,
  onClose,
  reorg,
  pending,
  onCreate,
}: {
  mode: "closed" | "create" | "edit";
  onClose: () => void;
  reorg?: Reorg;
  pending: boolean;
  onCreate: (f: Omit<Reorg, "id">) => void;
}) {
  const qc = useQueryClient();
  const initial = (): Omit<Reorg, "id"> => (mode === "edit" && reorg ? { ...reorg } : blankReorg());
  const [draft, setDraft] = useState<Omit<Reorg, "id">>(initial);
  const [lastMode, setLastMode] = useState(mode);
  if (mode !== lastMode) {
    setLastMode(mode);
    setDraft(initial());
  }

  const updateM = useMutation({
    retry: false,
    mutationFn: (changed: Partial<Omit<Reorg, "id">>) => updateReorg(reorg!.id, changed),
    onSuccess: () => {
      toast.success("Détails enregistrés");
      onClose();
    },
    onError: (e) => toast.error(saveErrorMessage(e)),
    onSettled: () => qc.invalidateQueries({ queryKey: ["nro", "reorgs"] }),
  });

  const f = (k: "depot" | "depotCode" | "agent" | "chef" | "kickoff" | "volumeStart" | "implementation") => ({
    value: draft[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setDraft((d) => ({ ...d, [k]: e.target.value })),
  });
  const busy = pending || updateM.isPending;

  return (
    <Sheet open={mode !== "closed"} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{mode === "create" ? "Nouvelle réorganisation" : "Détails de la réorganisation"}</SheetTitle>
          <SheetDescription className="sr-only">Dépôt, intervenants et dates clés</SheetDescription>
        </SheetHeader>
        <form
          id="reorg-form"
          className="grid gap-4 px-4"
          onSubmit={(e) => {
            e.preventDefault();
            const clean = { ...draft, depot: draft.depot.trim(), depotCode: draft.depotCode.trim() };
            if (!clean.depot) return;
            if (mode === "create") onCreate(clean);
            else if (reorg) {
              const changed: Partial<Omit<Reorg, "id">> = {};
              (Object.keys(clean) as (keyof typeof clean)[]).forEach((k) => {
                if (k === "phaseNA") return;
                if (clean[k] !== reorg[k]) (changed as Record<string, unknown>)[k] = clean[k];
              });
              if (Object.keys(changed).length === 0) onClose();
              else updateM.mutate(changed);
            }
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="f-depot">Nom du dépôt / de la réorganisation</Label>
            <Input id="f-depot" {...f("depot")} required />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="f-code">Code de dépôt</Label>
            <Input id="f-code" {...f("depotCode")} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="f-type">Type de réorganisation</Label>
            <Select value={draft.type} onValueChange={(v) => setDraft((d) => ({ ...d, type: v }))}>
              <SelectTrigger id="f-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REORG_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="f-agent">Agent Optimisation des itinéraires</Label>
            <Input id="f-agent" {...f("agent")} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="f-chef">Chef Optimisation des itinéraires</Label>
            <Input id="f-chef" {...f("chef")} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="f-kick">Réunion de lancement</Label>
            <Input id="f-kick" type="date" {...f("kickoff")} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="f-vol">Début de la mesure de volume</Label>
            <Input id="f-vol" type="date" {...f("volumeStart")} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="f-impl">Date de mise en œuvre</Label>
            <Input id="f-impl" type="date" {...f("implementation")} />
          </div>
        </form>
        <SheetFooter>
          <Button type="submit" form="reorg-form" disabled={busy}>
            {busy && <Loader2 className="animate-spin" aria-hidden="true" />}
            {mode === "create" ? "Créer" : "Enregistrer"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
