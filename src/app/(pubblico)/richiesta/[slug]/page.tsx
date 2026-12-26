import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { desc, eq } from "drizzle-orm";
import { LeadWizard, type LeadClient } from "@/components/site/lead-wizard";
import { TrackEvent } from "@/components/site/track-event";
import { ButtonLink } from "@/components/ui/button";
import { LogoPartner } from "@/components/ui/logo-partner";
import { userOfAreas } from "@/lib/auth/session";
import { getMunicipalities } from "@/lib/data/catalog";
import { getRequestContext } from "@/lib/data/partners";
import { atLeastOne, listPublicPartnerPaths } from "@/lib/data/paths";
import { db } from "@/lib/db/client";
import { leads, users } from "@/lib/db/schema";

export const metadata: Metadata = { title: "Richiedi un contatto", robots: { index: false } };

export async function generateStaticParams() {
  const paths = await listPublicPartnerPaths();
  return atLeastOne(paths.map((p) => ({ slug: p.slug })), "slug");
}

export default function RequestPage({ params, searchParams }: PageProps<"/richiesta/[slug]">) {
  return (
    <div className="container-page py-8">
      <Suspense fallback={<div className="h-[600px] animate-pulse rounded-lg bg-muted" />}>
        {Promise.all([params, searchParams]).then(([p, sp]) => (
          <Request slug={p.slug} service={typeof sp.servizio === "string" ? sp.servizio : undefined} />
        ))}
      </Suspense>
    </div>
  );
}

async function Request({ slug, service }: { slug: string; service?: string }) {
  const [ctx, places, client] = await Promise.all([getRequestContext(slug), getMunicipalities(), leadClient()]);
  if (!ctx || ctx.partner.accountStatus !== "active") notFound();
  // Dopo l'accesso si torna qui, con lo stesso servizio già scelto.
  const back = encodeURIComponent(`/richiesta/${slug}${service ? `?servizio=${encodeURIComponent(service)}` : ""}`);
  return (
    <div className="flex flex-col gap-6">
      <TrackEvent partnerId={ctx.partner.id} type="contact_click" />
      <Link href={ctx.partner.href} className="inline-flex items-center gap-1 self-start text-body-s font-semibold text-primary hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Torna al profilo
      </Link>
      <h1 className="font-display text-h1">Richiedi un contatto a {ctx.partner.displayName}</h1>
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        {client ? (
          <LeadWizard ctx={ctx} places={places.map((p) => `${p.name} (${p.provinceCode})`)} initialServiceSlug={service} client={client} />
        ) : (
          <AccountNeeded partnerName={ctx.partner.displayName} back={back} />
        )}
        <aside className="flex flex-col gap-4 self-start rounded-lg bg-subtle p-6">
          <div className="flex items-center gap-3">
            <LogoPartner name={ctx.partner.displayName} src={ctx.partner.logoUrl} size={48} />
            <div>
              <p className="font-semibold">{ctx.partner.displayName}</p>
              <p className="text-body-s text-ink-2">
                {ctx.partner.categoryName} · {ctx.partner.municipalityName}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-md bg-surface p-4">
            <p className="text-body-s">
              <span className="font-semibold">Consiglio:</span>{" "}
              {ctx.partner.type === "agency"
                ? "indica zona, budget e tempi anche se sono una stima: il primo contatto sarà più utile."
                : "indica misure e tempi anche se sono una stima. Il primo contatto sarà più utile e il preventivo più preciso."}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

/** Le richieste le invia solo chi ha un account cliente (cliente, 26/12/2026): lo stesso controllo è in submitLeadRequest. */
function AccountNeeded({ partnerName, back }: { partnerName: string; back: string }) {
  return (
    <div className="flex flex-col gap-6 self-start rounded-lg border border-line bg-surface p-6 md:p-8">
      <div className="flex flex-col gap-2">
        <h2 className="font-display text-h2">Per inviare la richiesta serve un account</h2>
        <p className="text-body text-ink-2">
          È gratis e ti serve un minuto. Poi torni qui e compili la richiesta per {partnerName}. Nella tua area ritrovi tutte le richieste che hai inviato.
        </p>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <ButtonLink href={`/accedi?modo=registrati&next=${back}`}>Crea il tuo account</ButtonLink>
        <ButtonLink href={`/accedi?next=${back}`} variant="secondary">
          Ho già un account
        </ButtonLink>
      </div>
    </div>
  );
}

/** Cliente entrato dall'accesso clienti con email confermata: nome ed email dell'account, telefono dell'ultima richiesta. */
async function leadClient(): Promise<LeadClient | null> {
  const user = await userOfAreas(["client"]);
  if (!user?.verifiedAt) return null;
  const [last] = await db.select({ phone: leads.clientPhone }).from(leads).where(eq(leads.clientEmail, user.email)).orderBy(desc(leads.createdAt)).limit(1);
  const [account] = await db.select({ phone: users.phone }).from(users).where(eq(users.id, user.id));
  return { name: user.name, email: user.email, phone: account?.phone ?? last?.phone ?? "" };
}
