import Link from "next/link";
import { Download } from "lucide-react";
import { resolveLeadReportAction } from "@/app/admin/actions";
import { ConfirmButton } from "@/components/admin/forms";
import { ago, dateOnly, dateTime } from "@/components/admin/ui";
import { REPORT_REASONS } from "@/lib/domain/lead-rules";
import { leadOutcome, sponsorshipState } from "@/lib/domain/admin";
import { cn } from "@/lib/utils";
import { aLuogo, formatEuro } from "@/lib/domain/format";
import type { AdminInvoice } from "@/lib/billing/invoices";

/** Elenchi del gestionale usati in più pagine: richieste dei clienti, sponsorizzazioni e fatture. */

const PILL = "inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-caption font-semibold whitespace-nowrap";
const TONE = { ok: "bg-subtle text-primary", warn: "bg-sponsor text-ink", bad: "bg-error-soft text-error", muted: "bg-muted text-ink-2" } as const;

const REPORT = {
  open: { label: "Segnalata: da decidere", style: TONE.warn },
  accepted: { label: "Segnalazione accolta", style: TONE.muted },
  rejected: { label: "Segnalazione respinta", style: TONE.muted },
} as const;

/** Link alla dashboard Stripe: in sandbox con /test, così si apre il cliente giusto. */
export function stripeDashboardUrl(kind: "customers" | "subscriptions", id: string) {
  const test = !process.env.STRIPE_SECRET_KEY?.startsWith("sk_live_");
  return `https://dashboard.stripe.com${test ? "/test" : ""}/${kind}/${id}`;
}

type LeadRow = {
  id: string;
  createdAt: Date;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  requestType: string;
  category: string;
  municipality: string;
  partnerId: string;
  partnerName: string;
  status: string;
  charge: string;
  verifiedAt: Date | null;
  deliveredAt: Date | null;
  reportStatus: string | null;
  reportReason: string | null;
  /** Risposta all'email "Com'è andata?": null finché il cliente non risponde. */
  clientContacted: boolean | null;
};

/** A che punto è l'azienda con una richiesta consegnata, detto per il team (lo stato "Nuova" dell'Area Partner = non l'ha ancora aperta). */
export const PARTNER_PROGRESS: Record<string, string> = {
  new: "Non ancora aperta",
  seen: "Aperta, cliente non ancora chiamato",
  contacted: "Cliente chiamato",
  quote_sent: "Preventivo inviato",
  won: "Lavoro preso",
  lost: "Lavoro perso",
};

/** Stato di una richiesta in una pillola sola, più una riga su azienda, risposta del cliente e segnalazione. */
export function LeadState({ lead }: { lead: Pick<LeadRow, "verifiedAt" | "deliveredAt" | "charge" | "reportStatus" | "status" | "clientContacted"> }) {
  const outcome = leadOutcome(lead);
  const report = lead.reportStatus ? REPORT[lead.reportStatus as keyof typeof REPORT] : null;
  return (
    <span className="flex flex-col items-start gap-1">
      <span className="flex flex-wrap gap-1.5">
        <span className={cn(PILL, TONE[outcome.tone])}>{outcome.label}</span>
        {report && <span className={cn(PILL, report.style)}>{report.label}</span>}
      </span>
      {outcome.key === "delivered" && <span className="text-caption text-ink-2">Azienda: {PARTNER_PROGRESS[lead.status] ?? lead.status}</span>}
      {lead.clientContacted !== null && (
        <span className={cn("text-caption font-semibold", lead.clientContacted ? "text-primary" : "text-error")}>
          {lead.clientContacted ? "Il cliente dice: richiamato" : "Il cliente dice: nessuno l'ha richiamato"}
        </span>
      )}
    </span>
  );
}

const COLUMNS = { partner: "md:grid-cols-[88px_minmax(0,1fr)_minmax(0,200px)_240px]", own: "md:grid-cols-[88px_minmax(0,1fr)_240px]" } as const;

/** Elenco delle richieste: quando, cosa e chi, per quale azienda, a che punto è. Il titolo apre la scheda della richiesta. */
export function LeadList({ leads, now, showPartner = true }: { leads: LeadRow[]; now: Date; showPartner?: boolean }) {
  const cols = showPartner ? COLUMNS.partner : COLUMNS.own;
  return (
    <div>
      <div aria-hidden className={cn("hidden gap-4 border-b border-line px-5 py-2 text-caption font-semibold text-ink-2 md:grid", cols)}>
        <span>Arrivata</span>
        <span>Richiesta e cliente</span>
        {showPartner && <span>Azienda</span>}
        <span>Stato</span>
      </div>
      <ul className="divide-y divide-line">
        {leads.map((l) => (
          <li key={l.id} className={cn("grid gap-2 px-5 py-3 text-body-s md:items-start md:gap-4", cols)}>
            <span className="text-caption text-ink-2 md:pt-0.5" title={dateTime.format(l.createdAt)}>
              {ago(l.createdAt, now)}
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <Link href={`/admin/richieste/${l.id}`} className="font-semibold text-ink hover:text-primary hover:underline">
                {l.requestType}
              </Link>
              <span className="text-caption text-ink-2">
                {l.category} {aLuogo(l.municipality)} · {l.clientName || "Account eliminato"}
              </span>
            </span>
            {showPartner && (
              <Link href={`/admin/partner/${l.partnerId}`} className="min-w-0 truncate text-primary hover:underline md:pt-0.5">
                {l.partnerName}
              </Link>
            )}
            <LeadState lead={l} />
            {l.reportStatus && (
              <div className="md:col-span-full">
                <ReportDecision lead={l} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Segnalazione dell'azienda (PRD §7.4): motivo e, se è ancora aperta, la decisione del team. */
export function ReportDecision({ lead }: { lead: LeadRow }) {
  const reason = REPORT_REASONS.find((r) => r.value === lead.reportReason)?.label ?? lead.reportReason;
  return (
    <div className="flex flex-col gap-2 md:col-span-2 md:flex-row md:items-center md:justify-between">
      <p className="text-caption text-ink-2">
        Motivo della segnalazione: <strong className="text-ink">{reason}</strong>
      </p>
      {lead.reportStatus === "open" && (
        <div className="flex shrink-0 gap-2">
          <form action={resolveLeadReportAction.bind(null, lead.id)}>
            <input type="hidden" name="decision" value="accept" />
            <ConfirmButton size="s" confirm={`Accogliere la segnalazione di ${lead.partnerName}? La richiesta non conterà più tra quelle ricevute.`}>
              Accogli e restituisci
            </ConfirmButton>
          </form>
          <form action={resolveLeadReportAction.bind(null, lead.id)}>
            <input type="hidden" name="decision" value="reject" />
            <ConfirmButton size="s" variant="secondary" confirm={`Respingere la segnalazione di ${lead.partnerName}? La richiesta resta conteggiata.`}>
              Respingi
            </ConfirmButton>
          </form>
        </div>
      )}
    </div>
  );
}

export const SPONSORSHIP_KIND = { home: "Logo in Home", search: "Boost nella ricerca", area: "Zona in più" } as const;

const STATE = {
  scheduled: { label: "Programmata", style: TONE.muted },
  active: { label: "Attiva", style: TONE.ok },
  ending: { label: "Finisce entro 3 giorni", style: TONE.warn },
  ended: { label: "Finita", style: TONE.muted },
} as const;

type SponsorshipRow = { id: string; kind: keyof typeof SPONSORSHIP_KIND; partnerId: string; partnerName: string; zone: string; startsAt: Date; endsAt: Date };

export function SponsorshipList({ rows, now, showPartner = true }: { rows: SponsorshipRow[]; now: Date; showPartner?: boolean }) {
  return (
    <ul className="divide-y divide-line">
      {rows.map((s) => {
        const state = STATE[sponsorshipState(s, now)];
        return (
          <li key={s.id} className="grid gap-1 px-5 py-3 text-body-s md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:gap-4">
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="truncate font-semibold">
                {SPONSORSHIP_KIND[s.kind]}
                {showPartner && (
                  <>
                    {" · "}
                    <Link href={`/admin/partner/${s.partnerId}`} className="text-primary underline">
                      {s.partnerName}
                    </Link>
                  </>
                )}
              </span>
              <span className="truncate text-caption text-ink-2">{s.zone}</span>
            </span>
            <span className="flex flex-wrap items-center gap-2 text-caption text-ink-2">
              <span>
                {dateOnly.format(s.startsAt)} → {dateOnly.format(s.endsAt)}
              </span>
              <span className={cn(PILL, state.style)}>{state.label}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

const INVOICE_STATUS: Record<string, { label: string; style: string }> = {
  paid: { label: "Pagata", style: TONE.ok },
  open: { label: "Da pagare", style: TONE.warn },
  draft: { label: "Bozza", style: TONE.muted },
  void: { label: "Annullata", style: TONE.muted },
  uncollectible: { label: "Non riscossa", style: TONE.bad },
};

/** Fatture di Stripe (ricevute dei pagamenti), con il PDF da scaricare. */
export function InvoiceList({ rows, showPartner = true }: { rows: AdminInvoice[]; showPartner?: boolean }) {
  return (
    <ul className="divide-y divide-line">
      {rows.map((i) => {
        const status = INVOICE_STATUS[i.status ?? ""] ?? { label: i.status ?? "—", style: TONE.muted };
        return (
          <li key={i.id} className="grid gap-1 px-5 py-3 text-body-s md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:gap-4">
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="truncate font-semibold">
                {i.number ?? "Bozza"} · {formatEuro(i.totalCents)}
                {showPartner && (
                  <>
                    {" · "}
                    {i.partner ? (
                      <Link href={`/admin/partner/${i.partner.id}`} className="text-primary underline">
                        {i.partner.name}
                      </Link>
                    ) : (
                      <span className="font-normal text-ink-2">{i.customerName ?? i.customerEmail ?? "cliente senza azienda"}</span>
                    )}
                  </>
                )}
              </span>
              <span className="truncate text-caption text-ink-2">
                {dateOnly.format(i.createdAt)} · imponibile {formatEuro(i.subtotalCents)}, IVA {formatEuro(i.taxCents)}
                {i.description && ` · ${i.description}`}
              </span>
              {i.period && (
                <span className="text-caption font-semibold text-ink">
                  {i.trial ? "Prova gratuita" : "Piano valido"} dal {dateOnly.format(i.period.start)} al {dateOnly.format(i.period.end)}
                  {i.trial && ": la fattura vera arriva col primo addebito"}
                </span>
              )}
            </span>
            <span className="flex flex-wrap items-center gap-3 text-caption">
              {i.pdfUrl && (
                <a href={i.pdfUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">
                  PDF <Download className="size-3.5" aria-hidden />
                </a>
              )}
              <span className={cn(PILL, status.style)}>{status.label}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
