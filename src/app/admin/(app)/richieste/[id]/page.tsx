import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Mail, Phone } from "lucide-react";
import { connection } from "next/server";
import { z } from "zod";
import { LeadState, ReportDecision } from "@/components/admin/lists";
import { AdminPageHeader, AdminSkeleton, dateTime, Panel } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/auth/session";
import { getLeadAdmin } from "@/lib/data/admin";
import { aLuogo, formatPhone } from "@/lib/domain/format";

export const metadata = { title: "Richiesta" };

export default function LeadAdminPage({ params }: PageProps<"/admin/richieste/[id]">) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      {params.then((p) => (
        <LeadDetail id={p.id} />
      ))}
    </Suspense>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[180px_minmax(0,1fr)] gap-3 py-2">
      <dt className="text-ink-2">{label}</dt>
      <dd className="min-w-0 break-words font-semibold">{children || "—"}</dd>
    </div>
  );
}

async function LeadDetail({ id }: { id: string }) {
  await requireAdmin();
  if (!z.uuid().safeParse(id).success) notFound();
  await connection();
  const lead = await getLeadAdmin(id);
  if (!lead) notFound();

  // Storia: gli eventi della richiesta (conferma, consegna, azienda, segnalazione) più modulo ed email "Com'è andata?", in ordine di tempo.
  const history = [
    { at: lead.createdAt, text: lead.verifiedAt ? "Il cliente ha compilato il modulo" : "Il cliente ha compilato il modulo ma non ha ancora confermato il codice" },
    ...lead.events.map((e) => ({ at: e.createdAt, text: e.message })),
    lead.followUpSentAt && { at: lead.followUpSentAt, text: "Mandata al cliente l'email \"Com'è andata?\"" },
    lead.clientAnsweredAt && {
      at: lead.clientAnsweredAt,
      text: lead.clientContacted ? "Il cliente ha risposto: l'azienda l'ha richiamato" : "Il cliente ha risposto: nessuno l'ha richiamato",
    },
  ]
    .filter((h): h is { at: Date; text: string } => Boolean(h))
    .sort((a, b) => a.at.getTime() - b.at.getTime());

  const deleted = !lead.clientEmail;

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title={lead.requestType}
        subtitle={`${lead.category} ${aLuogo(lead.municipality)} · arrivata il ${dateTime.format(lead.createdAt)}`}
        back={{ href: "/admin/richieste", label: "Tutte le richieste" }}
      >
        <LeadState lead={lead} />
      </AdminPageHeader>

      {lead.reportStatus && (
        <Panel title="Segnalazione dell'azienda">
          <div className="p-5">
            <ReportDecision lead={lead} />
          </div>
        </Panel>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-6">
          <Panel title="Cosa chiede il cliente">
            <dl className="divide-y divide-line px-5 py-2 text-body-s">
              {lead.service && lead.service !== lead.requestType && <Row label="Servizio">{lead.service}</Row>}
              <Row label="Tipo di lavoro">{lead.requestType}</Row>
              {lead.answers.map((a) => (
                <Row key={a.key} label={a.label}>
                  {a.key === "mq" ? `${a.value} m²` : a.value}
                </Row>
              ))}
              <Row label="Quando vorrebbe iniziare">{lead.timing}</Row>
              <Row label="Quando richiamarlo">{lead.callbackSlot}</Row>
              <Row label="Comune">{lead.municipality}</Row>
            </dl>
            {lead.description && (
              <div className="flex flex-col gap-2 border-t border-line p-5">
                <h3 className="text-body-s font-semibold">Descrizione del cliente</h3>
                <p className="rounded-md bg-subtle p-4 text-body whitespace-pre-line">{lead.description}</p>
              </div>
            )}
          </Panel>

          <Panel title="Storia">
            <ol className="flex flex-col gap-2.5 p-5 text-body-s">
              {history.map((h, i) => (
                <li key={i} className="grid gap-1 sm:grid-cols-[160px_minmax(0,1fr)] sm:gap-3">
                  <span className="text-ink-2">{dateTime.format(h.at)}</span>
                  <span>{h.text}</span>
                </li>
              ))}
            </ol>
          </Panel>
        </div>

        <aside className="flex flex-col gap-6">
          <Panel title="Cliente">
            {deleted ? (
              <p className="p-5 text-body-s text-ink-2">Il cliente ha eliminato il suo account: nome e contatti non ci sono più.</p>
            ) : (
              <div className="flex flex-col gap-3 p-5 text-body-s">
                <p className="text-body font-semibold">{lead.clientName}</p>
                <a href={`tel:${lead.clientPhone}`} className="inline-flex items-center gap-2 text-primary hover:underline">
                  <Phone className="size-4" aria-hidden /> {formatPhone(lead.clientPhone)}
                </a>
                <a href={`mailto:${lead.clientEmail}`} className="inline-flex items-center gap-2 break-all text-primary hover:underline">
                  <Mail className="size-4 shrink-0" aria-hidden /> {lead.clientEmail}
                </a>
                <Link href={`/admin/richieste?q=${encodeURIComponent(lead.clientEmail)}`} className="font-semibold text-primary hover:underline">
                  Altre richieste di questo cliente
                </Link>
              </div>
            )}
          </Panel>

          <Panel title="Azienda">
            <div className="flex flex-col gap-3 p-5 text-body-s">
              <Link href={`/admin/partner/${lead.partnerId}`} className="text-body font-semibold text-primary hover:underline">
                {lead.partnerName}
              </Link>
              <Link href={`/admin/richieste?partner=${lead.partnerId}`} className="font-semibold text-primary hover:underline">
                Tutte le richieste di questa azienda
              </Link>
            </div>
          </Panel>
        </aside>
      </div>
    </div>
  );
}
