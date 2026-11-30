import { ConsentBanner } from "@/components/site/consent";
import type { Metadata } from "next";
import { Suspense } from "react";
import { BellLink, UnreadBell } from "@/components/partner/bell";
import { BoostLock } from "@/components/partner/boost-lock";
import { CompanySwitcher } from "@/components/partner/company-switcher";
import { PartnerSidebar } from "@/components/partner/sidebar";
import { PartnerTabs } from "@/components/partner/tabs";
import { EmailVerifyBanner } from "@/components/site/email-verify-banner";
import { ListingReviewBanner } from "@/components/partner/listing-review-banner";
import { currentPartnerView, requirePartner } from "@/lib/auth/session";
import { Eye } from "lucide-react";

export const metadata: Metadata = { title: { default: "Area Partner", template: "%s · Area Partner" }, robots: { index: false } };

const bell = (
  <Suspense fallback={<BellLink unread={0} />}>
    <UnreadBell />
  </Suspense>
);
const boostLock = (
  <Suspense fallback={null}>
    <BoostLock />
  </Suspense>
);

/** Da sospeso il menu si riduce ad abbonamento e aiuto, senza campanella: le altre pagine rimandano all'abbonamento. */
async function Sidebar() {
  const { partner } = await requirePartner({ allowSuspended: true, allowView: true });
  return partner.accountStatus === "suspended" ? <PartnerSidebar bell={null} suspended /> : <PartnerSidebar bell={bell} boostLock={boostLock} />;
}

const viewUntil = new Intl.DateTimeFormat("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });

/**
 * Vista del team dal gestionale ("Vedi come l'azienda"): tutti i moduli e pulsanti della pagina disattivati dal
 * fieldset. È solo per chi guarda: le azioni la rifiutano comunque (requirePartner senza allowView).
 */
async function ViewFrame({ children }: { children: React.ReactNode }) {
  if (!(await currentPartnerView())) return children;
  return (
    <fieldset disabled className="contents">
      {children}
    </fieldset>
  );
}

/** In cima alla pagina, prima di ogni altro avviso: chi guarda deve capire subito che è la vista del team. */
async function ViewBanner() {
  if (!(await currentPartnerView())) return null;
  const { partner, view } = await requirePartner({ allowSuspended: true, allowView: true });
  if (!view) return null;
  return (
    <div role="status" className="mb-6 flex flex-wrap items-center gap-3 rounded-lg border border-info bg-info-soft p-4 text-body-s text-ink">
      <Eye aria-hidden className="size-5 shrink-0 text-info" />
      <p className="min-w-0 flex-1">
        <strong>Vista del team, in sola lettura.</strong> Stai guardando l&apos;Area Partner di {partner.displayName} come la vede
        l&apos;azienda, fino alle {viewUntil.format(view.expiresAt)}. Non puoi modificare niente.
      </p>
      <form action="/area-partner/vista" method="post">
        <button type="submit" className="h-10 rounded-md bg-primary px-4 font-semibold text-on-brand">
          Esci dalla vista
        </button>
      </form>
    </div>
  );
}

export default function PartnerLayout({ children }: LayoutProps<"/area-partner">) {
  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <Suspense fallback={<PartnerSidebar bell={bell} boostLock={boostLock} />}>
        <Sidebar />
      </Suspense>
      <main id="contenuto" className="min-w-0 flex-1 px-4 py-6 sm:px-8 lg:py-8">
        <Suspense fallback={null}>
          <ViewBanner />
        </Suspense>
        <Suspense fallback={null}>
          <div className="mb-6 empty:hidden">
            <EmailVerifyBanner audience="business" />
          </div>
        </Suspense>
        <Suspense fallback={null}>
          <div className="mb-6 empty:hidden">
            <ListingReviewBanner />
          </div>
        </Suspense>
        <Suspense fallback={null}>
          <CompanySwitcher />
        </Suspense>
        {/* L'URL è un dato della richiesta: le schede arrivano dentro un Suspense. */}
        <Suspense fallback={null}>
          <PartnerTabs />
        </Suspense>
        <Suspense fallback={null}>
          <ViewFrame>{children}</ViewFrame>
        </Suspense>
      </main>
      {/* Legge l'indirizzo della pagina (usePathname): con Cache Components va dentro un Suspense. */}
      <Suspense fallback={null}>
        <ConsentBanner />
      </Suspense>
    </div>
  );
}
