import "server-only";
import { asc, eq, inArray, isNotNull } from "drizzle-orm";
import type Stripe from "stripe";
import { db } from "@/lib/db/client";
import { partners } from "@/lib/db/schema";
import { stripe } from "./stripe";

/**
 * Fatture di Stripe per il gestionale, lette a ogni apertura (sempre aggiornate, nessuna copia nel database).
 * Sono le ricevute dei pagamenti: la fattura elettronica SdI la emette il commercialista.
 */

export type InvoiceRow = {
  id: string;
  number: string | null;
  createdAt: Date;
  status: Stripe.Invoice.Status | null;
  customerId: string | null;
  customerName: string | null;
  customerEmail: string | null;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  description: string;
  pdfUrl: string | null;
  pageUrl: string | null;
  /** Periodo coperto dall'abbonamento (righe con inizio e fine diversi); assente per i pacchetti pagati una volta. */
  period?: { start: Date; end: Date };
  /** Ricevuta da 0 € dell'inizio della prova gratuita: la fattura vera arriva col primo addebito. */
  trial?: boolean;
};

/** Periodo del piano dalle righe della fattura: la "data di scadenza" del PDF di Stripe è solo quella del pagamento. */
function coveredPeriod(lines: Stripe.InvoiceLineItem[]): InvoiceRow["period"] {
  const spans = lines.map((l) => l.period).filter((p) => p && p.end > p.start);
  if (!spans.length) return undefined;
  return { start: new Date(Math.min(...spans.map((p) => p.start)) * 1000), end: new Date(Math.max(...spans.map((p) => p.end)) * 1000) };
}

export function toInvoiceRow(inv: Stripe.Invoice): InvoiceRow {
  return {
    id: inv.id,
    number: inv.number,
    createdAt: new Date(inv.created * 1000),
    status: inv.status,
    customerId: typeof inv.customer === "string" ? inv.customer : (inv.customer?.id ?? null),
    customerName: inv.customer_name,
    customerEmail: inv.customer_email,
    // Imponibile dopo gli sconti (promo del primo mese): il totale meno l'IVA, non il prezzo di listino.
    subtotalCents: inv.total_excluding_tax ?? inv.total - (inv.total_taxes ?? []).reduce((sum, t) => sum + t.amount, 0),
    taxCents: (inv.total_taxes ?? []).reduce((sum, t) => sum + t.amount, 0),
    totalCents: inv.total,
    description: inv.lines.data
      .map((l) => l.description)
      .filter(Boolean)
      .join(" · "),
    pdfUrl: inv.invoice_pdf ?? null,
    pageUrl: inv.hosted_invoice_url ?? null,
    period: coveredPeriod(inv.lines.data),
    trial: inv.billing_reason === "subscription_create" && inv.total === 0 ? true : undefined,
  };
}

export type AdminInvoice = InvoiceRow & { partner: { id: string; name: string } | null };

const PAGE = 50;

/** Fatture dalla più recente, di tutti o di una sola azienda; `after` è l'ultima fattura della pagina prima. */
export async function listInvoices(opts: { partnerId?: string; after?: string; limit?: number } = {}): Promise<{ rows: AdminInvoice[]; next: string | null }> {
  let customer: string | undefined;
  if (opts.partnerId) {
    const [p] = await db.select({ customer: partners.stripeCustomerId }).from(partners).where(eq(partners.id, opts.partnerId)).limit(1);
    // Azienda che non ha mai pagato con Stripe: nessuna fattura.
    if (!p?.customer) return { rows: [], next: null };
    customer = p.customer;
  }
  const page = await stripe().invoices.list({ limit: opts.limit ?? PAGE, customer, starting_after: opts.after });
  const rows = page.data.map(toInvoiceRow);
  const ids = [...new Set(rows.map((r) => r.customerId).filter((id): id is string => !!id))];
  const owners = ids.length
    ? await db.select({ id: partners.id, name: partners.displayName, customer: partners.stripeCustomerId }).from(partners).where(inArray(partners.stripeCustomerId, ids))
    : [];
  const byCustomer = new Map(owners.map((o) => [o.customer, { id: o.id, name: o.name }]));
  return {
    rows: rows.map((r) => ({ ...r, partner: (r.customerId && byCustomer.get(r.customerId)) || null })),
    next: page.has_more ? (rows.at(-1)?.id ?? null) : null,
  };
}

/** Aziende con un cliente Stripe, per il filtro della pagina Fatture. */
export function listInvoicedPartners() {
  return db
    .select({ id: partners.id, name: partners.displayName })
    .from(partners)
    .where(isNotNull(partners.stripeCustomerId))
    .orderBy(asc(partners.displayName));
}
