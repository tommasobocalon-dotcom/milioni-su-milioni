import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { logoutAdmin } from "@/app/admin/actions";
import { MfaForm } from "@/components/site/mfa-form";
import { ADMIN_DEMO_ACCOUNT, ADMIN_DEMO_TOTP_SECRET } from "@/lib/auth/demo";
import { userOfAreas } from "@/lib/auth/session";
import { isAdmin } from "@/lib/domain/admin";
import { parseEmailList } from "@/lib/domain/support";

export const metadata = { title: "Verifica in due passaggi" };

/**
 * Verifica in due passaggi del gestionale, obbligatoria (decisione D2): requireAdmin manda qui finché in questa
 * sessione non si è dato il codice. Chi non l'ha mai attivata la attiva qui, al primo accesso.
 */
export default function AdminMfaPage() {
  return (
    <main id="contenuto" className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <p aria-hidden className="font-wordmark text-3xl font-extrabold tracking-[-0.01em] text-brand">GECOITALIA</p>
          <h1 className="font-display text-h2">Verifica in due passaggi</h1>
        </div>
        <div className="flex flex-col gap-5 rounded-lg border border-line bg-surface p-6">
          <Suspense fallback={null}>
            <Step />
          </Suspense>
        </div>
      </div>
    </main>
  );
}

async function Step() {
  const user = await userOfAreas(["client", "business"]);
  if (!user) redirect("/admin/accedi");
  if (!isAdmin({ role: user.role, email: user.email, emailVerified: !!user.verifiedAt }, parseEmailList(process.env.ADMIN_EMAILS))) notFound();
  if (user.aal2) redirect("/admin");
  return (
    <>
      <p className="text-body-s text-ink-2">
        {user.mfa
          ? "Scrivi il codice che vedi adesso nell'app dei codici sul telefono."
          : "Per entrare nel gestionale serve la verifica in due passaggi: attivala adesso, una volta sola."}
      </p>
      <MfaForm mode={user.mfa ? "verify" : "enroll"} target="admin" />
      {process.env.NODE_ENV !== "production" && user.email === ADMIN_DEMO_ACCOUNT.email && (
        <p className="rounded-md border border-dashed border-info bg-info-soft p-3 text-body-s text-info">
          Ambiente di prova: la chiave da scrivere nell&apos;app è <strong>{ADMIN_DEMO_TOTP_SECRET}</strong>.
        </p>
      )}
      <p className="text-body-s text-ink-2">Hai perso il telefono? Chiedi a un altro amministratore di toglierla dal gestionale.</p>
      <form action={logoutAdmin}>
        <button type="submit" className="text-body-s font-semibold text-primary underline">
          Esci
        </button>
      </form>
    </>
  );
}
