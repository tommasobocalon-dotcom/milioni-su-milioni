import Link from "next/link";
import { Suspense } from "react";
import { ExternalLink } from "lucide-react";
import { connection } from "next/server";
import { stripeDashboardUrl } from "@/components/admin/lists";
import { AdminPageHeader, AdminSkeleton, dateOnly, dateTime, Empty, Panel } from "@/components/admin/ui";
import { ChipLink } from "@/components/ui/chip";
import { requireAdmin } from "@/lib/auth/session";
import { countSubscriptionsByFilter, listSubscriptionsAdmin, SUBSCRIPTION_FILTERS, type SubscriptionFilter } from "@/lib/data/admin";
import { formatEuro } from "@/lib/domain/format";
import { FREE_LEADS } from "@/lib/domain/free-plan";
import { cn } from "@/lib/utils";

export const metadata = { title: "Abbonamenti" };

const isFilter = (v: unknown): v is SubscriptionFilter => SUBSCRIPTION_FILTERS.some((f) => f.value === v);

const PILL = "inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-caption font-semibold whitespace-nowrap";
const STATUS = {
  active: { label: "Attivo", style: "bg-subtle text-primary" },
  activating: { label: "Da pagare", style: "bg-info-soft text-info" },
  suspended: { label: "Pagamento non riuscito", style: "bg-error-soft text-error" },
  cancelled: { label: "Disdetto", style: "bg-muted text-ink-2" },
} as const;

const COLS = "md:grid-cols-[minmax(0,1fr)_150px_minmax(0,220px)_200px]";

/** Avanzamento del piano gratuito: quante richieste ha già ricevuto e, se è finito, il giorno della 3ª. */
function FreeLeads({ free, used, endedAt }: { free: boolean; used: number | null; endedAt: Date | null }) {
  if (!free) return <span className="text-caption text-ink-2 max-md:hidden">—</span>;
  const n = Math.min(used ?? 0, FREE_LEADS);
  return (
    <span className="flex flex-col gap-1">
      <span className="flex items-center gap-2">
        <span className="flex gap-1" aria-hidden>
          {Array.from({ length: FREE_LEADS }, (_, i) => (
            <span key={i} className={cn("size-2.5 rounded-full", i < n ? (endedAt ? "bg-error" : "bg-primary") : "bg-muted ring-1 ring-line")} />
          ))}
        </span>
        <span className="font-semibold">
          {n} di {FREE_LEADS} ricevute
        </span>
      </span>
      {endedAt && <span className="text-caption font-semibold text-error">{FREE_LEADS}ª arrivata il {dateTime.format(endedAt)}: gratuito finito</span>}
    </span>
  );
}

export default function SubscriptionsPage({ searchParams }: PageProps<"/admin/abbonamenti">) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      {searchParams.then((sp) => (
        <Subscriptions filter={isFilter(sp.filtro) ? sp.filtro : undefined} />
      ))}
    </Suspense>
  );
}

async function Subscriptions({ filter }: { filter?: SubscriptionFilter }) {
  await requireAdmin();
  await connection();
  const [counts, rows] = await Promise.all([countSubscriptionsByFilter(), listSubscriptionsAdmin(filter)]);
  const href = (f?: string) => `/admin/abbonamenti${f ? `?filtro=${f}` : ""}`;

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Abbonamenti"
        subtitle={`${counts.attivi} a pagamento · ${counts.gratuiti} ${counts.gratuiti === 1 ? "gratuito" : "gratuiti"} · ${counts["gratuiti-finiti"]} ${counts["gratuiti-finiti"] === 1 ? "gratuito finito" : "gratuiti finiti"} · ${counts.sospesi} con pagamento non riuscito · prezzi IVA esclusa`}
      />

      <nav aria-label="Filtra gli abbonamenti" className="flex flex-wrap gap-2">
        <ChipLink href={href()} selected={!filter}>
          Tutti · {counts.all}
        </ChipLink>
        {SUBSCRIPTION_FILTERS.map((f) => (
          <ChipLink key={f.value} href={href(f.value)} selected={filter === f.value}>
            {f.label} · {counts[f.value]}
          </ChipLink>
        ))}
      </nav>

      <Panel>
        <p className="border-b border-line px-5 py-3 text-body-s text-ink-2">
          Il piano gratuito si chiude da solo quando l&apos;azienda riceve la {FREE_LEADS}ª richiesta: la scheda esce dalla ricerca finché non sceglie un piano a
          pagamento. Una segnalazione accolta non conta.
        </p>
        {rows.length === 0 ? (
          <Empty>Nessun abbonamento.</Empty>
        ) : (
          <div>
            <div aria-hidden className={cn("hidden gap-4 border-b border-line px-5 py-2 text-caption font-semibold text-ink-2 md:grid", COLS)}>
              <span>Azienda</span>
              <span>Piano</span>
              <span>Richieste del gratuito</span>
              <span>Stato</span>
            </div>
            <ul className="divide-y divide-line">
              {rows.map((s) => (
                <li key={s.id} className={cn("grid gap-2 px-5 py-3 text-body-s md:items-start md:gap-4", COLS)}>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <Link href={`/admin/partner/${s.partnerId}`} className="truncate font-semibold hover:underline">
                      {s.partnerName}
                    </Link>
                    <span className="text-caption text-ink-2">dal {dateOnly.format(s.createdAt)}</span>
                  </span>
                  <span className="flex flex-col gap-0.5">
                    <span className="font-semibold">{s.planName}</span>
                    {!s.free && (
                      <span className="text-caption text-ink-2">
                        {s.period === "yearly" ? `annuale, ${formatEuro(s.yearlyPriceCents)}` : `mensile, ${formatEuro(s.monthlyPriceCents)}`}
                      </span>
                    )}
                  </span>
                  <FreeLeads free={s.free} used={s.freeLeads} endedAt={s.freeEndedAt} />
                  <span className="flex flex-col items-start gap-1 text-caption text-ink-2">
                    <span className={cn(PILL, STATUS[s.status].style)}>
                      {s.free && s.status === "active" ? "Gratuito" : s.free && s.status === "suspended" ? "Gratuito finito" : STATUS[s.status].label}
                    </span>
                    {!s.free &&
                      s.status === "active" &&
                      (s.cancelAt ? (
                        <span className="font-semibold text-error">Disdetto, termina il {dateOnly.format(s.cancelAt)}</span>
                      ) : (
                        <span>Rinnovo il {dateOnly.format(s.currentPeriodEnd)}</span>
                      ))}
                    {s.stripeSubscriptionId && (
                      <a
                        href={stripeDashboardUrl("subscriptions", s.stripeSubscriptionId)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                      >
                        Apri in Stripe <ExternalLink className="size-3.5" aria-hidden />
                      </a>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Panel>
    </div>
  );
}
