import type { Metadata } from "next";
import { Suspense } from "react";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { PartnerSignupForm, type OptionGroup } from "@/components/site/partner-signup-form";
import { Button, ButtonLink } from "@/components/ui/button";
import { userOfAreas } from "@/lib/auth/session";
import { getCategories, getMunicipalities, getOpenProvinceCodes } from "@/lib/data/catalog";
import { VERIFICATION_TIME } from "@/lib/domain/billing";
import { isProvinceOpen } from "@/lib/domain/open-areas";
import { db } from "@/lib/db/client";
import { partnerMembers } from "@/lib/db/schema";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Registra la tua attività",
  description: "Crea la scheda della tua agenzia, studio tecnico o impresa artigiana e ricevi richieste verificate dalla tua zona.",
};

const TYPE_LABEL = { agency: "Agenzie immobiliari", technician: "Studi tecnici", artisan: "Artigiani", b2b: "Servizi per la casa" } as const;

const STEPS = ["Account", "Dati dell'attività", "Piano"];

function Steps({ current }: { current: number }) {
  return (
    <ol className="flex flex-wrap gap-x-6 gap-y-2 text-body-s" aria-label="Passi della registrazione">
      {STEPS.map((s, i) => (
        <li key={s} aria-current={i === current ? "step" : undefined} className={cn("flex items-center gap-2", i === current ? "font-semibold text-ink" : "text-ink-2")}>
          <span
            className={cn(
              "inline-flex size-6 items-center justify-center rounded-full text-caption font-semibold",
              i < current ? "bg-brand-soft text-brand" : i === current ? "bg-brand text-on-brand" : "bg-muted text-ink-2",
            )}
          >
            {i + 1}
          </span>
          {s}
        </li>
      ))}
    </ol>
  );
}

export default function PartnerSignupPage() {
  return (
    <section className="container-page flex max-w-3xl flex-col gap-8 py-12">
      <div className="flex flex-col gap-3">
        <p className="caps-label text-ink-2">Registrazione partner</p>
        <h1 className="font-display text-h1">Porta la tua attività su GecoItalia</h1>
        <p className="text-body text-ink-2">
          Pochi dati per creare la scheda, poi scegli il piano.
        </p>
        <p className="rounded-lg bg-subtle p-4 text-body-s">
          <strong>Attivazione in {VERIFICATION_TIME}.</strong> Dopo la registrazione controlliamo che i dati dell&apos;azienda siano veri. La scheda compare nei
          risultati a verifica conclusa e con il piano attivo.
        </p>
      </div>
      <Suspense fallback={<Steps current={0} />}>
        <SignupStep />
      </Suspense>
    </section>
  );
}

async function SignupStep() {
  const user = await userOfAreas(["business"]);
  // Chi ha attivato la verifica in due passaggi dà prima il codice, come nel resto dell'area aziende.
  if (user?.mfa && !user.aal2) redirect("/accedi/due-passaggi");
  if (!user) {
    return (
      <>
        <Steps current={0} />
        <div className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-6">
          <h2 className="text-h3 font-semibold">Prima crea il tuo account personale</h2>
          <p className="text-body-s text-ink-2">
            Serve per entrare nell&apos;Area Partner: email e password. Se hai già un account, accedi.
          </p>
          <ButtonLink href="/accedi/azienda?next=/registrazione-partner" className="self-start">
            Crea account o accedi
          </ButtonLink>
        </div>
      </>
    );
  }

  const [member] = await db.select({ id: partnerMembers.partnerId }).from(partnerMembers).where(eq(partnerMembers.userId, user.id)).limit(1);
  if (member) redirect("/area-partner/abbonamento");

  const [categories, allPlaces, open] = await Promise.all([getCategories(), getMunicipalities(), getOpenProvinceCodes()]);
  // Sede solo nelle province aperte dal gestionale → Zone (al lancio Treviso).
  const places = allPlaces.filter((p) => isProvinceOpen(p.provinceCode, open));
  const categoryGroups: OptionGroup[] = (Object.keys(TYPE_LABEL) as (keyof typeof TYPE_LABEL)[])
    .map((t) => ({ label: TYPE_LABEL[t], options: categories.filter((c) => c.partnerType === t).map((c) => ({ value: c.id, label: c.name })) }))
    .filter((g) => g.options.length > 0);
  const placeGroups: OptionGroup[] = [...new Set(places.map((p) => p.provinceName))].sort().map((province) => ({
    label: `Provincia di ${province}`,
    options: places.filter((p) => p.provinceName === province).map((p) => ({ value: String(p.id), label: p.name })),
  }));

  return (
    <>
      {/* Ci arriva anche chi ha scelto "Accedi" con un account senza azienda: deve capire perché e poter uscire. */}
      <section aria-labelledby="account-senza-azienda" className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-6">
        <div className="flex flex-col gap-2">
          <h2 id="account-senza-azienda" className="text-h3 font-semibold">
            Il tuo account non ha ancora un&apos;azienda
          </h2>
          <p className="text-body-s text-ink-2">
            Accesso come <strong className="break-all text-ink">{user.email}</strong>. Per entrare nell&apos;Area aziende registra qui sotto la tua attività: ne sarai il titolare. Se
            l&apos;hai già registrata con un&apos;altra email, esci e accedi con quella.
          </p>
        </div>
        <form method="post" action="/accedi/esci?area=azienda">
          <Button variant="secondary">
            <LogOut aria-hidden /> Esci
          </Button>
        </form>
      </section>
      <Steps current={1} />
      <PartnerSignupForm categories={categoryGroups} places={placeGroups} />
    </>
  );
}
