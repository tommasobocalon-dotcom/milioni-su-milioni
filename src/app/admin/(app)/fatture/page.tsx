import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { z } from "zod";
import { InvoiceList } from "@/components/admin/lists";
import { AdminPageHeader, AdminSkeleton, Empty, Panel } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/auth/session";
import { listInvoicedPartners, listInvoices } from "@/lib/billing/invoices";
import { stripeConfigured } from "@/lib/billing/stripe";
import { logError } from "@/lib/domain/log";

export const metadata = { title: "Fatture" };

const Filters = z.object({
  // Un filtro presente ma non valido non deve diventare "tutte le aziende": si mostra un errore.
  azienda: z.union([z.literal(""), z.uuid()]).optional().catch("non-valida"),
  dopo: z
    .string()
    .regex(/^in_[A-Za-z0-9]+$/)
    .optional()
    .catch(undefined),
});

export default function InvoicesPage({ searchParams }: PageProps<"/admin/fatture">) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      {searchParams.then((sp) => {
        const f = Filters.parse({ azienda: sp.azienda, dopo: sp.dopo });
        return <Invoices partnerId={f.azienda || undefined} invalid={f.azienda === "non-valida"} after={f.dopo} />;
      })}
    </Suspense>
  );
}

/** Fatture di Stripe lette al momento: tutte o di una sola azienda, 50 per pagina. */
async function Invoices({ partnerId, invalid, after }: { partnerId?: string; invalid?: boolean; after?: string }) {
  await requireAdmin();
  await connection();
  const header = <AdminPageHeader title="Fatture" subtitle="Ricevute dei pagamenti da Stripe, aggiornate a ogni apertura. La fattura elettronica la emette il commercialista." />;
  if (!stripeConfigured()) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <Panel>
          <Empty>Stripe non è collegato su questo sito: nessuna fattura da mostrare.</Empty>
        </Panel>
      </div>
    );
  }

  const [companies, result] = await Promise.all([
    listInvoicedPartners(),
    invalid
      ? Promise.resolve({ rows: [], next: null })
      : listInvoices({ partnerId, after }).catch((e) => {
      logError("[fatture] lettura da Stripe non riuscita", e);
      return null;
    }),
  ]);
  const query = (extra: Record<string, string | undefined>) => {
    const p = new URLSearchParams(Object.entries({ azienda: partnerId, ...extra }).filter((e): e is [string, string] => !!e[1]));
    return `/admin/fatture${p.size ? `?${p}` : ""}`;
  };

  return (
    <div className="flex flex-col gap-6">
      {header}
      <Panel>
        {/* Modulo GET: il filtro finisce nell'indirizzo e funziona anche senza JavaScript. */}
        <form action="/admin/fatture" className="flex flex-wrap items-end gap-2 p-5">
          <label className="flex min-w-0 flex-1 flex-col gap-1 text-body-s font-semibold sm:max-w-sm">
            Azienda
            <select name="azienda" defaultValue={partnerId ?? ""} className="h-10 rounded-md border border-line bg-surface px-3 font-normal">
              <option value="">Tutte le aziende</option>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="h-10 rounded-md bg-primary px-4 text-body-s font-semibold text-on-brand">
            Mostra
          </button>
        </form>

        <div className="border-t border-line">
          {!result ? (
            <Empty>Stripe non risponde in questo momento: riprova tra poco.</Empty>
          ) : invalid ? (
            <Empty>Azienda non valida nel filtro: scegline una dall&apos;elenco.</Empty>
          ) : result.rows.length === 0 ? (
            <Empty>{partnerId ? "Nessuna fattura per questa azienda." : "Nessuna fattura."}</Empty>
          ) : (
            <InvoiceList rows={result.rows} showPartner={!partnerId} />
          )}
        </div>

        {(after || result?.next) && (
          <div className="flex flex-wrap gap-4 border-t border-line px-5 py-4 text-body-s font-semibold">
            {after && (
              <Link href={query({})} className="text-primary hover:underline">
                Torna alle più recenti
              </Link>
            )}
            {result?.next && (
              <Link href={query({ dopo: result.next })} className="text-primary hover:underline">
                Fatture più vecchie
              </Link>
            )}
          </div>
        )}
      </Panel>
    </div>
  );
}
