import type { ReactNode } from "react";
import { Route } from "lucide-react";
import { Toaster } from "@/components/ui/sonner";

export function AppShell({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#etape"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:ring-2 focus:ring-ring"
      >
        Aller au contenu
      </a>
      <header className="sticky top-0 z-30 bg-brand-blue text-white shadow-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4">
          <span className="grid size-9 place-items-center rounded-xl bg-brand-red shadow-sm" aria-hidden="true">
            <Route className="size-5 text-white" />
          </span>
          <span className="text-base font-semibold tracking-tight">Suivi Réorganisation Routes</span>
          {action && <div className="ml-auto">{action}</div>}
        </div>
        <div className="h-1 bg-brand-red" aria-hidden="true" />
      </header>
      <main className="flex flex-1 flex-col">{children}</main>
      <Toaster />
    </div>
  );
}
