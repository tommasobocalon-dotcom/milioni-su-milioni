"use server";

import { and, eq, gt, isNotNull, sql } from "drizzle-orm";
import { updateTag } from "next/cache";
import { z } from "zod";
import { issueOtp, OTP_LIMITS, OtpRateLimitError, verifyOtp } from "@/lib/auth/otp-service";
import { userOfAreas } from "@/lib/auth/session";
import { ipRateLimited } from "@/lib/security/ip-limit";
import { logError } from "@/lib/domain/log";
import { TURNSTILE_ERROR, turnstileOk } from "@/lib/security/turnstile";
import { findPlace } from "@/lib/data/catalog";
import { getRequestContext } from "@/lib/data/partners";
import { db } from "@/lib/db/client";
import { leads, municipalities, partnerMembers, partners, users } from "@/lib/db/schema";
import { leadDetails, leadRecipients } from "@/lib/leads/notice";
import { maskEmail, normalizeEmail, normalizeItalianPhone } from "@/lib/domain/otp";
import { confirmLead, createPendingLead } from "@/lib/leads/service";
import { AGENCY_REQUEST_TYPES, CALLBACK_SLOTS, OTHER_REQUEST, questionsFor, TIMINGS } from "@/lib/leads/options";
import { alertTeam, DeliveryError, sendEmail, showDevCodes } from "@/lib/notify";

const RequestSchema = z.object({
  partnerSlug: z.string().min(1).max(120),
  requestType: z.string().trim().min(1, "Scegli il tipo di richiesta").max(120),
  serviceId: z.uuid().nullable(),
  answers: z.record(z.string(), z.string().trim().max(200, "Una risposta può avere al massimo 200 caratteri")),
  description: z.string().trim().max(2000, "La descrizione può avere al massimo 2000 caratteri"),
  municipality: z.string().trim().min(2, "Scrivi il comune dell'intervento").max(80, "Scegli un comune del Veneto dall'elenco"),
  timing: z.enum(TIMINGS, { error: "Dicci quando vorresti iniziare" }),
  callbackSlot: z.enum(CALLBACK_SLOTS, { error: "Scegli quando preferisci essere richiamato" }),
  name: z.string().trim().min(2, "Scrivi nome e cognome").max(80, "Nome e cognome: al massimo 80 caratteri"),
  email: z.email("Controlla l'indirizzo email").max(160, "Controlla l'indirizzo email"),
  phone: z.string().trim().min(6, "Scrivi un numero di telefono valido").max(25, "Scrivi un numero di telefono valido"),
  privacy: z.literal(true, { error: "Serve il consenso per inviare la richiesta" }),
  marketing: z.boolean(),
  /** Campo esca per i bot: deve restare vuoto. */
  website: z.string().max(0).optional(),
  /** Token di Cloudflare Turnstile (assente se il controllo è spento). */
  turnstileToken: z.string().max(4096).optional(),
});

export type LeadRequestInput = z.input<typeof RequestSchema>;

export type SubmitResult =
  | { ok: true; leadId: string; maskedEmail: string; devCode?: string; /** Già confermata: cliente entrato con la stessa email. */ confirmed?: boolean }
  | { ok: false; error: string; field?: string };

export async function submitLeadRequest(input: LeadRequestInput): Promise<SubmitResult> {
  const parsed = RequestSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, error: issue.message, field: String(issue.path[0] ?? "") };
  }
  const data = parsed.data;

  if (await ipRateLimited("lead", 30, 15)) return { ok: false, error: "Troppe richieste da questo dispositivo. Riprova tra qualche minuto." };
  if (!(await turnstileOk(data.turnstileToken))) return { ok: false, error: TURNSTILE_ERROR };

  const ctx = await getRequestContext(data.partnerSlug);
  if (!ctx) return { ok: false, error: "Partner non trovato" };

  const phone = normalizeItalianPhone(data.phone);
  if (!phone) return { ok: false, error: "Scrivi un numero di telefono italiano valido", field: "phone" };
  const place = await findPlace(data.municipality);
  if (!place) return { ok: false, error: "Scegli un comune del Veneto dall'elenco", field: "municipality" };

  // Tipo di richiesta e servizio devono essere tra quelli offerti.
  const isAgency = ctx.partner.type === "agency";
  // Il servizio è quello col nome scelto (le agenzie scelgono un tipo di richiesta, non un servizio).
  const service = isAgency ? null : ctx.services.find((s) => s.name === data.requestType) ?? null;
  if (data.serviceId && data.serviceId !== service?.id) return { ok: false, error: "Servizio non valido" };
  const validTypes = isAgency ? [...AGENCY_REQUEST_TYPES] : [...ctx.services.map((s) => s.name), OTHER_REQUEST];
  if (!validTypes.includes(data.requestType)) return { ok: false, error: "Tipo di richiesta non valido", field: "requestType" };

  // Solo le domande previste, con i valori ammessi.
  const answers = [];
  for (const q of questionsFor(ctx.questions, service?.id ?? null, data.requestType)) {
    const value = data.answers[q.key]?.trim() ?? "";
    if (!value) {
      if (q.required) return { ok: false, error: `Rispondi a: ${q.label}`, field: q.key };
      continue;
    }
    if (q.type === "select" && !q.options?.some((o) => o.value === value)) return { ok: false, error: `Valore non valido per: ${q.label}` };
    if (q.type === "number" && !/^\d{1,6}$/.test(value)) return { ok: false, error: `Scrivi un numero per: ${q.label}`, field: q.key };
    answers.push({ key: q.key, label: q.label, value });
  }

  const email = normalizeEmail(data.email);
  // Cliente entrato dall'accesso clienti con questa email, già confermata: il codice non aggiunge niente.
  const client = await userOfAreas(["client"]);
  const trusted = !!client?.verifiedAt && normalizeEmail(client.email) === email;
  // Senza codice manca il limite per email di issueOtp: stesso limite contando le richieste di quell'email.
  if (trusted && (await tooManyLeads(email))) return { ok: false, error: "Hai inviato molte richieste: riprova tra qualche minuto." };

  const leadId = await createPendingLead({
    partnerId: ctx.partner.id,
    categoryId: ctx.partner.categoryId,
    serviceId: service?.id ?? null,
    municipalityId: place.id,
    requestType: data.requestType,
    answers,
    description: data.description || null,
    timing: data.timing,
    callbackSlot: data.callbackSlot,
    clientName: data.name,
    clientEmail: email,
    clientPhone: phone,
    privacyConsent: true,
    marketingConsent: data.marketing,
  });

  if (trusted) {
    await deliverLead({ id: leadId, email, partnerName: ctx.partner.displayName });
    return { ok: true, leadId, maskedEmail: maskEmail(email), confirmed: true };
  }

  try {
    const { code } = await issueOtp({ purpose: "lead", channel: "email", target: email, leadId });
    await sendCode(email, ctx.partner.displayName, code);
    return { ok: true, leadId, maskedEmail: maskEmail(email), devCode: showDevCodes() ? code : undefined };
  } catch (e) {
    if (e instanceof OtpRateLimitError) return { ok: false, error: e.message };
    if (e instanceof DeliveryError) return codeFailed(e);
    throw e;
  }
}

async function tooManyLeads(email: string): Promise<boolean> {
  const now = Date.now();
  const [{ last10, last24 }] = await db
    .select({
      last10: sql<number>`count(*) filter (where ${leads.createdAt} > ${new Date(now - 10 * 60_000).toISOString()}::timestamptz)::int`,
      last24: sql<number>`count(*)::int`,
    })
    .from(leads)
    .where(and(eq(leads.clientEmail, email), gt(leads.createdAt, new Date(now - 24 * 3600_000))));
  return last10 >= OTP_LIMITS.perTenMinutes || last24 >= OTP_LIMITS.perDay;
}

/** Il codice di verifica della richiesta arriva per email (dal 14/11/2026 niente più SMS). */
function sendCode(email: string, partnerName: string, code: string) {
  return sendEmail(
    email,
    `Il tuo codice per la richiesta a ${partnerName}`,
    `Il tuo codice per confermare la richiesta a ${partnerName} è ${code}. Scade tra 10 minuti.`,
  );
}

const CODE_FAILED = "Non riusciamo a inviare l'email con il codice in questo momento. Riprova tra qualche minuto.";

async function codeFailed(e: DeliveryError): Promise<{ ok: false; error: string }> {
  logError("[codice] codice della richiesta non inviato:", e);
  await alertTeam("Codice delle richieste non inviato", `Un cliente non ha ricevuto il codice per confermare la richiesta: ${e.message}\n\nControllare Brevo (chiave, dominio, limiti di invio).`);
  return { ok: false, error: CODE_FAILED };
}

/** Le email dopo la conferma sono avvisi: se non partono la richiesta resta valida, si registra solo l'errore. */
async function bestEffort(what: string, send: Promise<void>) {
  try {
    await send;
  } catch (e) {
    logError(`[email] ${what} non inviata:`, e);
  }
}

async function pendingLead(leadId: string) {
  if (!z.uuid().safeParse(leadId).success) return null;
  const [lead] = await db
    .select({ id: leads.id, email: leads.clientEmail, verifiedAt: leads.verifiedAt, partnerName: partners.displayName })
    .from(leads)
    .innerJoin(partners, eq(partners.id, leads.partnerId))
    .where(eq(leads.id, leadId));
  return lead ?? null;
}

export type VerifyResult = { ok: true; leadId: string } | { ok: false; error: string };

export async function verifyLeadRequest(leadId: string, code: string): Promise<VerifyResult> {
  const lead = await pendingLead(leadId);
  if (!lead) return { ok: false, error: "Richiesta non trovata" };
  if (!lead.verifiedAt) {
    if (!/^\d{6}$/.test(code.trim())) return { ok: false, error: "Il codice è di 6 cifre" };
    const check = await verifyOtp({ purpose: "lead", target: lead.email, code, leadId });
    if (check === "wrong") return { ok: false, error: "Codice non corretto. Controlla l'email e riprova." };
    if (check === "expired") return { ok: false, error: "Il codice è scaduto: chiedine uno nuovo." };
    if (check === "locked") return { ok: false, error: "Troppi tentativi: chiedi un nuovo codice." };
    await deliverLead(lead);
  }
  return { ok: true, leadId: lead.id };
}

/** Email confermata (codice o accesso clienti): la richiesta parte e avvisa azienda e cliente. */
async function deliverLead(lead: { id: string; email: string; partnerName: string }) {
  const { outcome, partnerId, freeEnded } = await confirmLead(lead.id);
  if (outcome !== "delivered") return;
  await bestEffort("avviso al partner", notifyPartner(partnerId, lead.id, freeEnded));
  await bestEffort(
    "conferma al cliente",
    sendEmail(
      lead.email,
      `Richiesta inviata a ${lead.partnerName}`,
      `Abbiamo inviato la tua richiesta a ${lead.partnerName}, che ti ricontatterà nella fascia oraria che hai indicato. Tra qualche giorno ti chiederemo com'è andata.`,
    ),
  );
}

export async function resendLeadCode(leadId: string): Promise<{ ok: boolean; error?: string; devCode?: string }> {
  const lead = await pendingLead(leadId);
  if (!lead || lead.verifiedAt) return { ok: false, error: "Richiesta già confermata o non trovata" };
  try {
    const { code } = await issueOtp({ purpose: "lead", channel: "email", target: lead.email, leadId });
    await sendCode(lead.email, lead.partnerName, code);
    return { ok: true, devCode: showDevCodes() ? code : undefined };
  } catch (e) {
    if (e instanceof OtpRateLimitError) return { ok: false, error: e.message };
    if (e instanceof DeliveryError) return codeFailed(e);
    throw e;
  }
}

async function notifyPartner(partnerId: string, leadId: string, freeEnded = false) {
  const [p] = await db.select({ email: partners.email, name: partners.displayName, slug: partners.slug }).from(partners).where(eq(partners.id, partnerId));
  if (!p) return;
  if (freeEnded) {
    // Piano gratuito finito con questa richiesta: la scheda esce subito dai risultati.
    updateTag(`partner:${p.slug}`);
    updateTag("catalog");
  }
  // Scrive all'email della scheda e ai titolari con email confermata.
  const owners = await db
    .select({ email: users.email })
    .from(partnerMembers)
    .innerJoin(users, eq(users.id, partnerMembers.userId))
    .where(and(eq(partnerMembers.partnerId, partnerId), eq(partnerMembers.role, "owner"), isNotNull(users.emailVerifiedAt)));
  const to = leadRecipients(p.email, owners.map((o) => o.email));
  if (!to.length) return;
  const [lead] = await db
    .select({ charge: leads.charge, requestType: leads.requestType, timing: leads.timing, callbackSlot: leads.callbackSlot, place: municipalities.name })
    .from(leads)
    .innerJoin(municipalities, eq(municipalities.id, leads.municipalityId))
    .where(eq(leads.id, leadId));
  if (!lead) return;
  const appUrl = process.env.APP_URL ?? "http://localhost:3000";
  const details = leadDetails(lead);
  const send = (subject: string, body: string) => Promise.all(to.map((email) => sendEmail(email, subject, body)));
  if (lead.charge === "locked") {
    // Piano gratuito oltre le 3 richieste: si dice cosa chiede, senza dati del cliente.
    await send(
      `Nuova richiesta a ${lead.place}: scegli un piano per vederla`,
      `Ciao ${p.name},\n\nhai una nuova richiesta di contatto, ma hai già ricevuto le 3 gratuite.\n\n${details}\n\nScegli un piano per vedere nome, telefono ed email del cliente: ${appUrl}/area-partner/abbonamento`,
    );
    return;
  }
  if (freeEnded) {
    await send(
      `Nuova richiesta a ${lead.place}: era l'ultima gratuita`,
      `Ciao ${p.name},\n\nhai una nuova richiesta di contatto verificata: è la 3ª e ultima del piano gratuito.\n\n${details}\n\nNome, telefono, email e descrizione del cliente li trovi nell'Area Partner: ${appUrl}/area-partner/lead/${leadId}\n\nDa adesso la tua scheda non compare più nei risultati: scegli un piano per tornare online e continuare a ricevere richieste, con le promo del lancio: ${appUrl}/area-partner/abbonamento`,
    );
    return;
  }
  await send(
    `Nuova richiesta di contatto a ${lead.place}`,
    `Ciao ${p.name},\n\nhai una nuova richiesta di contatto verificata su GecoItalia.\n\n${details}\n\nNome, telefono, email e descrizione del cliente li trovi nell'Area Partner: ${appUrl}/area-partner/lead/${leadId}\n\nRispondi presto: chi richiama per primo ha più possibilità di ottenere il lavoro.`,
  );
}
