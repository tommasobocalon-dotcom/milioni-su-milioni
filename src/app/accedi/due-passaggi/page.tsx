import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { logoutBusiness } from "@/app/accedi/actions";
import { MfaForm } from "@/components/site/mfa-form";
import { userOfAreas } from "@/lib/auth/session";
import { AuthShell } from "../auth-screen";

export const metadata: Metadata = { title: "Verifica in due passaggi", robots: { index: false } };

/**
 * Verifica in due passaggi per le aziende (facoltativa, decisione D2): chi l'ha attivata passa da qui a ogni accesso
 * all'Area Partner (requirePartner), chi non l'ha ancora attivata ci arriva dalla proposta nella home dell'Area Partner.
 */
export default function BusinessMfaPage() {
  return (
    <AuthShell audience="business">
      <Suspense fallback={null}>
        <Step />
      </Suspense>
    </AuthShell>
  );
}

async function Step() {
  const user = await userOfAreas(["business"]);
  if (!user) redirect("/accedi/azienda");
  if (user.mfa && user.aal2) redirect("/area-partner");
  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-h1">Verifica in due passaggi</h1>
        <p className="text-body text-ink-2">
          {user.mfa
            ? "Scrivi il codice che vedi adesso nell'app dei codici sul telefono."
            : "Proteggi l'Area Partner: anche con la password giusta, senza il tuo telefono non si entra."}
        </p>
      </div>
      <MfaForm mode={user.mfa ? "verify" : "enroll"} target="partner" />
      <div className="flex flex-col gap-2 text-body-s text-ink-2">
        {user.mfa ? (
          <p>
            Hai perso il telefono?{" "}
            <Link href="/assistenza" className="font-semibold text-primary underline">
              Scrivi all&apos;assistenza
            </Link>
            : dopo un controllo la togliamo e la riattivi.
          </p>
        ) : (
          <Link href="/area-partner" className="font-semibold text-primary underline">
            Non ora, torna all&apos;Area Partner
          </Link>
        )}
        <form action={logoutBusiness}>
          <button type="submit" className="font-semibold text-primary underline">
            Esci
          </button>
        </form>
      </div>
    </>
  );
}
