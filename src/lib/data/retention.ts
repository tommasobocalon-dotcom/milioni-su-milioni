import "server-only";
import { and, eq, isNotNull, like, lt, ne, or, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { auditLogs, authTokens, leads, otpCodes, partnerViews, profileEvents, sessions, supportTickets } from "@/lib/db/schema";

/**
 * Tempi di conservazione dell'informativa privacy (/privacy, "Per quanto tempo li conserviamo"), indicati dal legale
 * il 1/12/2026. Gira ogni notte col cron di /api/cron/esito-richieste. Ogni passo si può ripetere senza danni.
 */
export const RETENTION = {
  /** Richieste di contatto: anonimizzate 24 mesi dopo l'invio. */
  leadsMonths: 24,
  /** Ticket dell'assistenza: cancellati 24 mesi dopo la chiusura; 10 anni se reclamo formale o contestazione. */
  ticketsMonths: 24,
  ticketsLegalHoldMonths: 120,
  /** Registro di sicurezza (IP, accessi e tentativi falliti): cancellato dopo 6 mesi. */
  securityLogMonths: 6,
} as const;

const monthsBefore = (now: Date, months: number) => {
  const d = new Date(now);
  d.setUTCMonth(d.getUTCMonth() - months);
  return d;
};

export async function applyRetention(now = new Date()) {
  // Richieste: come per l'account cancellato, all'azienda resta il lavoro ma senza chi l'ha chiesto.
  const anonymized = await db
    .update(leads)
    .set({ clientName: "Richiesta anonimizzata", clientEmail: "", clientPhone: "", description: null, answers: [], marketingConsent: false, followUpToken: null })
    .where(and(lt(leads.createdAt, monthsBefore(now, RETENTION.leadsMonths)), ne(leads.clientEmail, "")))
    .returning({ id: leads.id });

  // Ticket chiusi (con i loro messaggi, on delete cascade). Quelli ancora aperti restano finché il team non li chiude.
  const tickets = await db
    .delete(supportTickets)
    .where(
      and(
        eq(supportTickets.status, "resolved"),
        or(
          and(eq(supportTickets.legalHold, false), lt(supportTickets.lastMessageAt, monthsBefore(now, RETENTION.ticketsMonths))),
          and(eq(supportTickets.legalHold, true), lt(supportTickets.lastMessageAt, monthsBefore(now, RETENTION.ticketsLegalHoldMonths))),
        ),
      ),
    )
    .returning({ id: supportTickets.id });

  // Registro di sicurezza: limiti per IP e accessi. Le azioni del team e dei pagamenti restano (registro delle attività).
  const logs = await db
    .delete(auditLogs)
    .where(and(or(like(auditLogs.action, "ip.%"), like(auditLogs.action, "auth.%")), lt(auditLogs.createdAt, monthsBefore(now, RETENTION.securityLogMonths))))
    .returning({ id: auditLogs.id });

  // Pulizia tecnica: sessioni, codici e link scaduti, viste del team chiuse; impronte delle visite dei giorni passati
  // (servono solo a contare una visita al giorno, e il sale di quei giorni è già cancellato).
  const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 3600_000);
  await db.delete(sessions).where(lt(sessions.expiresAt, now));
  // Sessioni di Supabase Auth oltre i 30 giorni: il cookie dell'area dura 30 giorni dall'accesso, poi non servono più.
  // (Il server di prova di Kali non ha lo schema auth.)
  const { rows: [{ hasAuth }] } = await db.execute<{ hasAuth: boolean }>(sql`select to_regclass('auth.sessions') is not null as "hasAuth"`);
  if (hasAuth) await db.execute(sql`delete from auth.sessions where created_at < ${now.toISOString()}::timestamptz - interval '30 days'`);
  await db.delete(otpCodes).where(lt(otpCodes.expiresAt, twoDaysAgo));
  await db.delete(authTokens).where(lt(authTokens.expiresAt, twoDaysAgo));
  await db.delete(partnerViews).where(lt(partnerViews.expiresAt, twoDaysAgo));
  await db.update(profileEvents).set({ visitor: null }).where(and(isNotNull(profileEvents.visitor), lt(profileEvents.createdAt, twoDaysAgo)));

  return { leads: anonymized.length, tickets: tickets.length, securityLogs: logs.length };
}
