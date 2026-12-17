import "server-only";
import { and, eq, gt, inArray, isNotNull, isNull, lte, ne, or, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { followUpOptOuts, leads, municipalities, partners } from "@/lib/db/schema";
import { sendEmail } from "@/lib/notify";
import { logError } from "@/lib/domain/log";
import { aLuogo } from "@/lib/domain/format";

const DAY = 24 * 60 * 60 * 1000;
/** L'email parte dopo 3 giorni dalla consegna; oltre 14 non ha più senso chiedere. */
const AFTER_DAYS = 3;
const UNTIL_DAYS = 14;

/**
 * Email "Com'è andata?" ai clienti le cui richieste sono state consegnate da 3 a 14 giorni, una volta sola per
 * richiesta (cron giornaliero, /api/cron/esito-richieste). Esclude chi ha già risposto e le richieste segnalate e
 * accolte. La richiesta viene segnata prima dell'invio, così due esecuzioni insieme non mandano due email; se l'invio
 * fallisce il segno si toglie e si riprova il giorno dopo.
 */
export async function sendFollowUps(now = new Date()): Promise<number> {
  // ponytail: un'unica UPDATE senza limite; a qualche migliaio di richieste al giorno dividere in blocchi.
  const due = await db
    .update(leads)
    // Codice nuovo a ogni invio (256 bit da due uuid casuali): il link non usa l'id della richiesta, che l'azienda conosce.
    .set({ followUpSentAt: now, followUpToken: sql`replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')` })
    .where(
      and(
        isNull(leads.followUpSentAt),
        isNull(leads.clientContacted),
        isNotNull(leads.deliveredAt),
        lte(leads.deliveredAt, new Date(now.getTime() - AFTER_DAYS * DAY)),
        gt(leads.deliveredAt, new Date(now.getTime() - UNTIL_DAYS * DAY)),
        or(isNull(leads.reportStatus), ne(leads.reportStatus, "accepted")),
        // Chi ha chiesto di non riceverla più (link in fondo all'email).
        sql`not exists (select 1 from ${followUpOptOuts} where ${followUpOptOuts.email} = ${leads.clientEmail})`,
      ),
    )
    .returning({ id: leads.id });
  if (due.length === 0) return 0;

  const rows = await db
    .select({
      id: leads.id,
      token: leads.followUpToken,
      email: leads.clientEmail,
      name: leads.clientName,
      requestType: leads.requestType,
      municipality: municipalities.name,
      partnerName: partners.displayName,
    })
    .from(leads)
    .innerJoin(partners, eq(partners.id, leads.partnerId))
    .innerJoin(municipalities, eq(municipalities.id, leads.municipalityId))
    .where(inArray(leads.id, due.map((d) => d.id)));

  const appUrl = process.env.APP_URL ?? "http://localhost:3000";
  let sent = 0;
  for (const r of rows) {
    try {
      await sendEmail(
        r.email,
        `Com'è andata con ${r.partnerName}?`,
        [
          `Ciao ${r.name},`,
          `qualche giorno fa hai chiesto a ${r.partnerName} di ricontattarti per "${r.requestType}" ${aLuogo(r.municipality)}.`,
          // Solo verifica del servizio (legittimo interesse, informativa privacy): niente proposte di altre aziende.
          `Hai ricevuto risposta dall'azienda? Aiutaci a verificare che il servizio funzioni, basta un clic: ${appUrl}/richiesta/com-e-andata/${r.token}`,
          "È l'unica email che ti mandiamo per questa richiesta.",
          `Non vuoi ricevere più email come questa? ${appUrl}/richiesta/com-e-andata/${r.token}#non-scrivermi`,
        ].join("\n\n"),
      );
      sent++;
    } catch (e) {
      logError("[email] com'è andata non inviata:", e);
      await db.update(leads).set({ followUpSentAt: null }).where(eq(leads.id, r.id));
    }
  }
  return sent;
}

/** "Non scrivermi più": l'email della richiesta non riceve più l'email "Com'è andata?". false se il codice non vale. */
export async function optOutFollowUps(token: string): Promise<boolean> {
  if (!isFollowUpToken(token)) return false;
  const { rows } = await db.execute<{ email: string }>(sql`
    insert into ${followUpOptOuts} (email)
    select ${leads.clientEmail} from ${leads} where ${leads.followUpToken} = ${token} and ${leads.clientEmail} <> ''
    on conflict do nothing
    returning email`);
  return rows.length > 0 || (await isOptedOut(token));
}

/** L'email della richiesta con questo codice ha già chiesto di non ricevere più l'email "Com'è andata?". */
export async function isOptedOut(token: string): Promise<boolean> {
  if (!isFollowUpToken(token)) return false;
  const [row] = await db
    .select({ email: followUpOptOuts.email })
    .from(followUpOptOuts)
    .innerJoin(leads, eq(leads.clientEmail, followUpOptOuts.email))
    .where(eq(leads.followUpToken, token))
    .limit(1);
  return !!row;
}

/** Il codice del link "Com'è andata?": 64 caratteri esadecimali. */
export const isFollowUpToken = (v: string) => /^[0-9a-f]{64}$/.test(v);

/** Risposta del cliente dalla pagina /richiesta/com-e-andata/[codice]. Solo richieste consegnate; false se non lo è. */
export async function answerFollowUp(token: string, contacted: boolean): Promise<boolean> {
  if (!isFollowUpToken(token)) return false;
  const updated = await db
    .update(leads)
    .set({ clientContacted: contacted, clientAnsweredAt: new Date() })
    .where(and(eq(leads.followUpToken, token), isNotNull(leads.deliveredAt)))
    .returning({ id: leads.id });
  return updated.length > 0;
}
