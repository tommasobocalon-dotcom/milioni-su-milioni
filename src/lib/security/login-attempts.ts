import "server-only";
import { and, count, eq, gt } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { auditLogs } from "@/lib/db/schema";

/** Anti forza bruta per email: oltre 10 password sbagliate in 15 minuti l'accesso si ferma. */
export const FAILED_LIMIT = { attempts: 10, minutes: 15 };

/**
 * Prenota un tentativo di accesso prima di chiedere la password a Supabase: scrive subito la riga `auth.login_failed`
 * e poi conta. Contando dopo aver scritto, con tante richieste nello stesso istante ognuna vede anche le altre, quindi
 * al massimo 10 password arrivano a Supabase (prima si contava e poi si scriveva: 50 richieste in parallelo passavano
 * tutte). `n` è la posizione del tentativo nella finestra (10 = quello che fa scattare il blocco). Null = bloccato; la
 * riga si toglie, così chi insiste non allunga il blocco. Password giusta o errore del servizio: releaseLoginAttempt.
 */
export async function reserveLoginAttempt(email: string): Promise<{ id: string; n: number } | null> {
  const [row] = await db.insert(auditLogs).values({ actor: email, action: "auth.login_failed", entity: "login", entityId: email }).returning({ id: auditLogs.id });
  const since = new Date(Date.now() - FAILED_LIMIT.minutes * 60_000);
  const [{ n }] = await db
    .select({ n: count() })
    .from(auditLogs)
    .where(and(eq(auditLogs.entity, "login"), eq(auditLogs.entityId, email), eq(auditLogs.action, "auth.login_failed"), gt(auditLogs.createdAt, since)));
  if (n > FAILED_LIMIT.attempts) {
    await releaseLoginAttempt(row.id);
    return null;
  }
  return { id: row.id, n };
}

/** Il tentativo non era una password sbagliata: non conta per il blocco. */
export async function releaseLoginAttempt(id: string): Promise<void> {
  await db.delete(auditLogs).where(eq(auditLogs.id, id));
}
