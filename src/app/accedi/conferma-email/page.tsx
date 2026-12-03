import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AuthShell } from "../auth-screen";
import { confirmEmail } from "./actions";

// Il token sta nell'URL: niente indicizzazione e niente Referer verso altri siti.
export const metadata: Metadata = { title: "Conferma la tua email", robots: { index: false }, referrer: "no-referrer" };

/**
 * Pagina del link di conferma: la conferma parte dal pulsante (POST), non dall'apertura del link, che gli antivirus
 * delle caselle aziendali fanno da soli. Modulo semplice: funziona anche prima che la pagina carichi JavaScript.
 */
export default function ConfirmEmailPage({ searchParams }: PageProps<"/accedi/conferma-email">) {
  return (
    <AuthShell>
      <Suspense fallback={null}>
        <Step searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function Step({ searchParams }: { searchParams: PageProps<"/accedi/conferma-email">["searchParams"] }) {
  const { token, per, next } = await searchParams;
  if (typeof token !== "string" || !token) redirect("/accedi?avviso=link-scaduto");
  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-h1">Conferma la tua email</h1>
        <p className="text-body text-ink-2">Ultimo passo: conferma che l&apos;indirizzo è tuo ed entri subito.</p>
      </div>
      <form action={confirmEmail} className="flex flex-col gap-4">
        <input type="hidden" name="token" value={token} />
        {per === "azienda" && <input type="hidden" name="per" value="azienda" />}
        {typeof next === "string" && next && <input type="hidden" name="next" value={next} />}
        <Button type="submit">
          Conferma ed entra <ArrowRight aria-hidden />
        </Button>
      </form>
    </>
  );
}
