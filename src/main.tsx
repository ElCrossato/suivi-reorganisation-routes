import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut, type User } from "firebase/auth";
import { LoaderCircle, LogOut } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { HomePage } from "@/pages/home";
import { auth, googleProvider } from "@/lib/firebase";
import "./index.css";

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1 } } });

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.56c2.08-1.92 3.28-4.74 3.28-8.1z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.56-2.77c-.98.66-2.23 1.06-3.72 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.44.34-2.1V7.06H2.18A11 11 0 0 0 1 12c0 1.77.43 3.45 1.18 4.94l3.66-2.84z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A10.96 10.96 0 0 0 12 1 11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" />
    </svg>
  );
}

function Connexion() {
  const [erreur, setErreur] = useState("");
  const [enCours, setEnCours] = useState(false);
  const connecter = async () => {
    setErreur("");
    setEnCours(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (e) {
      const code = (e as { code?: string }).code ?? "";
      if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      if (code !== "auth/popup-closed-by-user" && code !== "auth/cancelled-popup-request")
        setErreur("La connexion n’a pas fonctionné. Réessayez.");
    } finally {
      setEnCours(false);
    }
  };
  return (
    <div id="etape" className="flex flex-1 items-center justify-center bg-gradient-to-br from-[#004a8e] via-[#0467c6] to-[#3685d1] px-4 py-16">
      <div className="w-full max-w-sm rounded-3xl bg-white p-8 text-center text-[#111111] shadow-2xl">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#b3200f]">Optimisation des itinéraires</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#004a8e]">Suivi Réorganisation Routes</h1>
        <p className="mt-3 text-sm text-[#4d4d4d]">Connectez-vous pour accéder aux réorganisations de l’équipe.</p>
        <Button className="mt-6 h-11 w-full gap-3 border bg-white text-[#111111] hover:bg-[#e5eff9]" onClick={connecter} disabled={enCours}>
          {enCours ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <GoogleIcon />}Se connecter avec Google
        </Button>
        {erreur && (
          <p role="alert" className="mt-3 text-sm font-medium text-[#b3200f]">
            {erreur}
          </p>
        )}
      </div>
    </div>
  );
}

function Racine() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => onAuthStateChanged(auth, (u) => {
    queryClient.clear();
    setUser(u);
  }), []);
  const action = user ? (
    <Button variant="ghost" size="sm" className="text-white hover:bg-white/15 hover:text-white" onClick={() => void signOut(auth)}>
      <LogOut aria-hidden="true" />
      <span className="hidden sm:inline">Se déconnecter</span>
    </Button>
  ) : null;
  return (
    <AppShell action={action}>
      {user === undefined ? (
        <div role="status" className="flex flex-1 items-center justify-center gap-2 py-24 text-sm text-muted-foreground">
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          Chargement…
        </div>
      ) : user ? (
        <HomePage key={user.uid} />
      ) : (
        <Connexion />
      )}
    </AppShell>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Racine />
    </QueryClientProvider>
  </StrictMode>,
);
