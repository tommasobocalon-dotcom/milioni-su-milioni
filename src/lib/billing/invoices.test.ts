import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { toInvoiceRow } = await import("./invoices");

/** Riga di una fattura Stripe per il gestionale: importi in centesimi, IVA sommata, descrizione dalle voci. */
describe("toInvoiceRow", () => {
  const invoice = {
    id: "in_1",
    number: "KCDOLYA0-0004",
    created: Date.UTC(2026, 10, 23, 10) / 1000,
    status: "paid",
    customer: "cus_1",
    customer_name: "auris farm",
    customer_email: "auri@example.com",
    subtotal: 8900,
    subtotal_excluding_tax: 8900,
    total_excluding_tax: 3900,
    total: 4758,
    total_taxes: [{ amount: 858 }],
    invoice_pdf: "https://pay.stripe.com/invoice/pdf",
    hosted_invoice_url: "https://invoice.stripe.com/i/1",
    lines: { data: [{ description: "1 × Piano Normal (a €89.00/mese)" }, { description: null }] },
  };

  // Primo mese in promo: listino 89 €, sconto 50 €, imponibile 39 € + IVA 8,58 € = 47,58 €.
  it("legge importi dopo lo sconto, IVA, stato, descrizione e PDF", () => {
    expect(toInvoiceRow(invoice as never)).toEqual({
      id: "in_1",
      number: "KCDOLYA0-0004",
      createdAt: new Date(Date.UTC(2026, 10, 23, 10)),
      status: "paid",
      customerId: "cus_1",
      customerName: "auris farm",
      customerEmail: "auri@example.com",
      subtotalCents: 3900,
      taxCents: 858,
      totalCents: 4758,
      description: "1 × Piano Normal (a €89.00/mese)",
      pdfUrl: "https://pay.stripe.com/invoice/pdf",
      pageUrl: "https://invoice.stripe.com/i/1",
    });
  });

  // La "data di scadenza" del PDF di Stripe è la scadenza del pagamento: il periodo del piano sta nelle righe.
  it("periodo coperto dall'abbonamento, preso dalle righe; nessun periodo per i pacchetti pagati una volta", () => {
    const at = (iso: string) => Date.parse(iso) / 1000;
    const monthly = toInvoiceRow({
      ...invoice,
      lines: { data: [{ description: "1 × Piano Premium (a €199.00/mese)", period: { start: at("2026-12-03T21:05:00Z"), end: at("2027-01-03T21:05:00Z") } }] },
    } as never);
    expect(monthly.period).toEqual({ start: new Date("2026-12-03T21:05:00Z"), end: new Date("2027-01-03T21:05:00Z") });

    const oneOff = toInvoiceRow({
      ...invoice,
      lines: { data: [{ description: "Sponsorizzato nella ricerca · 48 ore", period: { start: at("2026-12-03T21:08:00Z"), end: at("2026-12-03T21:08:00Z") } }] },
    } as never);
    expect(oneOff.period).toBeUndefined();
  });

  it("fattura senza IVA, cliente espanso e bozza senza numero", () => {
    const row = toInvoiceRow({ ...invoice, number: null, status: "draft", customer: { id: "cus_2" }, total_taxes: null, invoice_pdf: null } as never);
    expect(row).toMatchObject({ number: null, status: "draft", customerId: "cus_2", taxCents: 0, pdfUrl: null });
  });

  it("riconosce la ricevuta da 0 € della prova gratuita, non il primo pagamento vero", () => {
    const zero = { ...invoice, billing_reason: "subscription_create", total: 0, total_excluding_tax: 0, total_taxes: [] };
    expect(toInvoiceRow(zero as never).trial).toBe(true);
    expect(toInvoiceRow({ ...invoice, billing_reason: "subscription_create" } as never).trial).toBeUndefined();
  });
});
