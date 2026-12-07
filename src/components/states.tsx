import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { auth } from "@/lib/firebase";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-center">
      {Icon && <Icon className="size-10 text-muted-foreground" aria-hidden="true" />}
      <p className="font-medium">{title}</p>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action}
    </div>
  );
}

/** Erreur de lecture Firebase : accès refusé, hors ligne ou autre. */
export function ConnectorErrorState({ error, action }: { error: unknown; connector?: string; action?: ReactNode }) {
  const code = (error as { code?: string } | null)?.code ?? "";
  const email = auth.currentUser?.email ?? "";
  let title = "Impossible de charger les données";
  let text = "Vérifiez votre connexion Internet, puis réessayez.";
  if (code === "permission-denied") {
    title = "Accès non autorisé";
    text = `Le compte ${email || "connecté"} n’est pas encore membre de l’équipe. Demandez à l’administrateur de l’ajouter dans Firebase (collection nro_membres).`;
  } else if (code === "unavailable") {
    title = "Hors ligne";
  }
  return (
    <div role="alert" className="flex flex-col items-center gap-3 py-16 text-center">
      <p className="font-medium">{title}</p>
      <p className="max-w-md text-sm text-muted-foreground">{text}</p>
      {action}
    </div>
  );
}
