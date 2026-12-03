"use server";

import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { signIn } from "@/app/accedi/actions";
import { destroySession, requireAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { auditLogs, leadEvents, leads, partnerMembers, partners, provinces, subscriptions, supportMessages, supportTickets } from "@/lib/db/schema";

import { accountStatusFrom, listingStatus } from "@/lib/domain/billing";
import { REPORT_REASONS } from "@/lib/domain/lead-rules";
import { MESSAGE_MAX, TICKET_STATUSES } from "@/lib/domain/support";

import { syncFreePlan } from "@/lib/leads/service";
import { replyToTicket } from "@/lib/support/service";
import type { FormState } from "@/components/ui/message-form";

/**
 * Azioni del Backoffice. Ognuna passa da requireAdmin(), valida l'input e lascia una riga nel
 * registro attività (PRD §10, "Audit log di tutte le azioni amministrative").
 */

const Id = z.uuid();

export type AdminSignInState = { error: string; field?: "email" | "password"; email: string } | null;

/**
 * Accesso al gestionale come azione del modulo: funziona anche se si preme "Entra" prima che la pagina
 * abbia caricato JavaScript, e la password viaggia sempre nel corpo della richiesta, mai nell'indirizzo.
 */
export async function adminSignIn(_prev: AdminSignInState, formData: FormData): Promise<AdminSignInState> {
  const email = String(formData.get("email") ?? "");
  const res = await signIn(email, String(formData.get("password") ?? ""), "/admin");
  return { error: res.error, field: res.field === "name" ? undefined : res.field, email };
}

/** Esce e torna alla pagina di accesso del gestionale (non a quella del sito). */
export async function logoutAdmin() {
  await destroySession("client");
  await destroySession("business");
  redirect("/admin/accedi");
}
const Body = z.string().trim().min(2, "Scrivi il messaggio").max(MESSAGE_MAX, "Messaggio troppo lungo");

async function ticketNumber(ticketId: string) {
  const [t] = await db.select({ number: supportTickets.number }).from(supportTickets).where(eq(supportTickets.id, ticketId));
  return t?.number ?? null;
}

/** Scheda pubblica e risultati di ricerca del partner, dopo un cambio di stato o badge. */
async function refreshPartnerPages(partnerId: string) {
  const [p] = await db.select({ slug: partners.slug }).from(partners).where(eq(partners.id, partnerId));
  if (p) updateTag(`partner:${p.slug}`);
  updateTag("catalog");
  revalidatePath("/admin", "layout");
}

function refreshTicket(number: number) {
  revalidatePath("/admin", "layout");
  revalidatePath(`/area-partner/assistenza/${number}`);
}

export async function replyTicketAction(ticketId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  if (!Id.safeParse(ticketId).success) return { error: "Ticket non valido" };
  const body = Body.safeParse(formData.get("body"));
  if (!body.success) return { error: body.error.issues[0].message };
  const result = await replyToTicket(ticketId, admin, body.data);
  if (!result) return { error: "Ticket non trovato" };
  if (result.emailError) return { error: `L'email non è partita (${result.emailError}): la risposta non è stata salvata, riprova tra poco.` };
  const number = await ticketNumber(ticketId);
  if (number) refreshTicket(number);
  return { ok: "Risposta inviata" };
}

export async function addTicketNoteAction(ticketId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  if (!Id.safeParse(ticketId).success) return { error: "Ticket non valido" };
  const body = Body.safeParse(formData.get("body"));
  if (!body.success) return { error: body.error.issues[0].message };
  const number = await ticketNumber(ticketId);
  if (!number) return { error: "Ticket non trovato" };
  await db.transaction(async (tx) => {
    await tx.insert(supportMessages).values({ ticketId, kind: "note", authorName: admin.name, authorUserId: admin.id, body: body.data });
    // Nel registro solo che c'è una nota, non il testo.
    await tx.insert(auditLogs).values({ actor: admin.email, action: "support.note", entity: "support_ticket", entityId: ticketId });
  });
  refreshTicket(number);
  return { ok: "Nota salvata" };
}

const TicketStatus = z.enum(TICKET_STATUSES.map((s) => s.value));

export async function setTicketStatusAction(ticketId: string, formData: FormData) {
  const admin = await requireAdmin();
  const status = TicketStatus.safeParse(formData.get("status"));
  if (!Id.safeParse(ticketId).success || !status.success) return;
  const [t] = await db.update(supportTickets).set({ status: status.data }).where(eq(supportTickets.id, ticketId)).returning({ number: supportTickets.number });
  if (!t) return;
  await db.insert(auditLogs).values({ actor: admin.email, action: "support.status", entity: "support_ticket", entityId: ticketId, data: { status: status.data } });
  refreshTicket(t.number);
}

/** Reclamo o contestazione: il ticket si conserva 10 anni invece di 24 mesi (src/lib/data/retention.ts). */
export async function toggleTicketLegalHoldAction(ticketId: string) {
  const admin = await requireAdmin();
  if (!Id.safeParse(ticketId).success) return;
  const [t] = await db
    .update(supportTickets)
    .set({ legalHold: sql`not ${supportTickets.legalHold}` })
    .where(eq(supportTickets.id, ticketId))
    .returning({ number: supportTickets.number, legalHold: supportTickets.legalHold });
  if (!t) return;
  await db.insert(auditLogs).values({ actor: admin.email, action: t.legalHold ? "support.legal_hold" : "support.legal_hold_off", entity: "support_ticket", entityId: ticketId });
  refreshTicket(t.number);
}

/** Prende in carico il ticket (o lo rilascia se era già suo), in un solo aggiornamento: due clic insieme non si pestano. */
export async function toggleTicketAssigneeAction(ticketId: string) {
  const admin = await requireAdmin();
  if (!Id.safeParse(ticketId).success) return;
  const [t] = await db
    .update(supportTickets)
    .set({ assigneeId: sql`case when ${supportTickets.assigneeId} = ${admin.id} then null else ${admin.id}::uuid end` })
    .where(eq(supportTickets.id, ticketId))
    .returning({ number: supportTickets.number, assigneeId: supportTickets.assigneeId });
  if (!t) return;
  await db.insert(auditLogs).values({ actor: admin.email, action: t.assigneeId ? "support.assign" : "support.unassign", entity: "support_ticket", entityId: ticketId });
  refreshTicket(t.number);
}

// ---------------------------------------------------------------------------
// Partner
// ---------------------------------------------------------------------------

const Verification = z.enum(["verified", "rejected", "pending"]);

/** Stato dato dagli abbonamenti, prima della verifica: senza abbonamenti l'azienda è "in attivazione". */
async function statusFromPlans(tx: Pick<typeof db, "select">, partnerId: string) {
  const subs = await tx
    .select({ status: subscriptions.status })
    .from(subscriptions)
    .where(and(eq(subscriptions.partnerId, partnerId), inArray(subscriptions.status, ["active", "suspended", "activating"])));
  return subs.length ? accountStatusFrom(subs.map((s) => s.status)) : "activating";
}

/**
 * Verifica del team (partita IVA, sede, documenti): dà il badge "Verificato" e, dal 20/11/2026, manda online la scheda
 * se il piano è attivo. Togliere la verifica la nasconde di nuovo. Una sospensione a mano resta com'è.
 */
/**
 * Apre o chiude una provincia (gestionale → Zone): da aperta compare nei risultati e nella mappa della Home, da chiusa
 * mostra "Inoltra una richiesta". Almeno una resta aperta, altrimenti la ricerca senza zona non saprebbe dove cercare.
 */
export async function setProvinceOpenAction(code: string, formData: FormData) {
  const admin = await requireAdmin();
  const open = formData.get("open") === "1";
  if (!/^[A-Z]{2}$/.test(code)) return;
  const done = await db.transaction(async (tx) => {
    const rows = await tx.select({ code: provinces.code, isOpen: provinces.isOpen }).from(provinces).for("update");
    const target = rows.find((r) => r.code === code);
    if (!target || target.isOpen === open) return false;
    if (!open && rows.filter((r) => r.isOpen).length === 1) return false;
    await tx.update(provinces).set({ isOpen: open }).where(eq(provinces.code, code));
    await tx.insert(auditLogs).values({ actor: admin.email, action: open ? "province.open" : "province.close", entity: "province", entityId: code, data: { open } });
    return true;
  });
  if (!done) return;
  updateTag("catalog");
  revalidatePath("/admin", "layout");
}

export async function setVerificationAction(partnerId: string, formData: FormData) {
  const admin = await requireAdmin();
  const status = Verification.safeParse(formData.get("status"));
  if (!Id.safeParse(partnerId).success || !status.success) return;
  const done = await db.transaction(async (tx) => {
    const [p] = await tx.select({ accountStatus: partners.accountStatus }).from(partners).where(eq(partners.id, partnerId)).for("update");
    if (!p) return false;
    const listing = p.accountStatus === "active" || p.accountStatus === "activating" ? listingStatus(await statusFromPlans(tx, partnerId), status.data) : p.accountStatus;
    await tx.update(partners).set({ verificationStatus: status.data, accountStatus: listing }).where(eq(partners.id, partnerId));
    await tx.insert(auditLogs).values({ actor: admin.email, action: "partner.verification", entity: "partner", entityId: partnerId, data: { status: status.data, accountStatus: listing } });
    return true;
  });
  if (done) await refreshPartnerPages(partnerId);
}

/**
 * Telefono perso: il team toglie la verifica in due passaggi a una persona dell'azienda, dopo averne controllato
 * l'identità (procedura con l'assistenza, PIANO-SUPABASE-AUTH.md fase 6). Al prossimo accesso entra con la sola password
 * e può riattivarla. Le sessioni aperte si chiudono.
 */
export async function resetMfaAction(partnerId: string, userId: string) {
  const admin = await requireAdmin();
  if (!Id.safeParse(partnerId).success || !Id.safeParse(userId).success) return;
  const done = await db.transaction(async (tx) => {
    const [member] = await tx
      .select({ userId: partnerMembers.userId })
      .from(partnerMembers)
      .where(and(eq(partnerMembers.partnerId, partnerId), eq(partnerMembers.userId, userId)));
    if (!member) return false;
    await tx.execute(sql`delete from auth.mfa_factors where user_id = ${userId}`);
    await tx.execute(sql`delete from auth.sessions where user_id = ${userId}`);
    await tx.insert(auditLogs).values({ actor: admin.email, action: "user.mfa_reset", entity: "user", entityId: userId, data: { partnerId } });
    return true;
  });
  if (done) revalidatePath(`/admin/partner/${partnerId}`);
}

/**
 * Sospensione manuale: la scheda sparisce dalle ricerche e i nuovi lead non vengono consegnati. Resta anche se Stripe
 * rinnova il piano (`suspendedByTeam`, 27/11/2026: prima il primo rinnovo la toglieva). La riattivazione toglie il
 * blocco e rimette lo stato che deriva da piano e verifica.
 */
export async function setAccountStatusAction(partnerId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  if (!Id.safeParse(partnerId).success) return { error: "Partner non valido" };
  const action = formData.get("action");
  if (action !== "suspend" && action !== "reactivate") return { error: "Azione non valida" };
  const next = await db.transaction(async (tx) => {
    const [p] = await tx.select({ verification: partners.verificationStatus }).from(partners).where(eq(partners.id, partnerId)).for("update");
    if (!p) return null;
    const status = action === "suspend" ? "suspended" : listingStatus(await statusFromPlans(tx, partnerId), p.verification);
    await tx.update(partners).set({ accountStatus: status, suspendedByTeam: action === "suspend" }).where(eq(partners.id, partnerId));
    await tx.insert(auditLogs).values({ actor: admin.email, action: `partner.${action}`, entity: "partner", entityId: partnerId, data: { status } });
    return status;
  });
  if (!next) return { error: "Partner non trovato" };
  await refreshPartnerPages(partnerId);
  return {
    ok:
      next === "suspended" && action === "suspend"
        ? "Partner sospeso"
        : next === "active"
          ? "Partner riattivato"
          : next === "activating"
            ? "Blocco tolto: la scheda va online quando il piano è pagato e i dati sono verificati"
            : "Blocco tolto, ma il pagamento del piano non è riuscito: torna online quando paga",
  };
}

// ---------------------------------------------------------------------------
// Moderazione: segnalazioni dei lead
// ---------------------------------------------------------------------------

/**
 * Decisione su un lead segnalato dal partner (PRD §7.4). Se la segnalazione è accolta il lead viene
 * restituito e non conta più tra quelli ricevuti.
 */
export async function resolveLeadReportAction(leadId: string, formData: FormData) {
  const admin = await requireAdmin();
  const decision = formData.get("decision");
  if (!Id.safeParse(leadId).success || (decision !== "accept" && decision !== "reject")) return;
  const now = new Date();
  const restarted = await db.transaction(async (tx) => {
    const [lead] = await tx.select().from(leads).where(eq(leads.id, leadId)).for("update");
    if (!lead || lead.reportStatus !== "open") return null;
    const reason = REPORT_REASONS.find((r) => r.value === lead.reportReason)?.label ?? lead.reportReason;
    if (decision === "reject") {
      await tx.update(leads).set({ reportStatus: "rejected" }).where(eq(leads.id, lead.id));
      await tx.insert(leadEvents).values({ leadId: lead.id, type: "report_rejected", message: `Segnalazione respinta (${reason}): il lead resta conteggiato`, actor: "Assistenza geco", createdAt: now });
    } else {
      const refunded = lead.charge === "token" || lead.charge === "quota";
      await tx.update(leads).set({ reportStatus: "accepted", charge: refunded ? "refunded" : lead.charge }).where(eq(leads.id, lead.id));
      await tx.insert(leadEvents).values({
        leadId: lead.id,
        type: "report_accepted",
        message: "Segnalazione accolta",
        actor: "Assistenza geco",
        createdAt: now,
      });
    }
    await tx.insert(auditLogs).values({ actor: admin.email, action: `lead.report_${decision}`, entity: "lead", entityId: lead.id, data: { partnerId: lead.partnerId } });
    // Una richiesta che non conta più può far ripartire il piano gratuito finito alla 3ª.
    return decision === "accept" && (await syncFreePlan(tx, lead.partnerId)) ? lead.partnerId : null;
  });
  if (restarted) await refreshPartnerPages(restarted);
  revalidatePath("/admin", "layout");
  revalidatePath("/area-partner", "layout");
}
