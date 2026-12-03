"use server";

import { and, count, eq, gt } from "drizzle-orm";
import { redirect } from "next/navigation";
import { userOfAreas } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { auditLogs } from "@/lib/db/schema";
import { logError } from "@/lib/domain/log";
import { ipRateLimited } from "@/lib/security/ip-limit";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * Verifica in due passaggi (fase 6 di PIANO-SUPABASE-AUTH.md, TOTP di Supabase): codice di 6 cifre da un'app come
 * Google Authenticator. `target`: dove si va dopo il codice, gestionale o Area Partner.
 */
type Target = "admin" | "partner";
const AFTER: Record<Target, string> = { admin: "/admin", partner: "/area-partner" };

/** Anti forza bruta: oltre 10 codici sbagliati in 15 minuti la verifica si ferma per quell'account. */
const FAILED_LIMIT = { attempts: 10, minutes: 15 };

export type EnrollResult = { ok: true; factorId: string; qr: string; secret: string } | { ok: false; error: string };
export type VerifyResult = { ok: false; error: string };

async function signedInUser() {
  const user = await userOfAreas(["client", "business"]);
  if (!user) redirect("/accedi");
  return user;
}

/** Attivazione: nuovo fattore TOTP (QR code e chiave da scrivere a mano). Quelli lasciati a metà si tolgono. */
export async function startMfaEnroll(): Promise<EnrollResult> {
  const user = await signedInUser();
  if (user.mfa) return { ok: false, error: "La verifica in due passaggi è già attiva." };
  const supabase = await supabaseServer();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  for (const f of factors?.all ?? []) if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "GecoItalia", issuer: "GecoItalia" });
  if (error || !data) {
    logError("[auth] attivazione della verifica in due passaggi non riuscita:", error);
    return { ok: false, error: "Non siamo riusciti ad avviare l'attivazione. Riprova tra qualche minuto." };
  }
  return { ok: true, factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

/** Codice dall'app: completa l'attivazione (`factorId` del nuovo fattore) o l'accesso (fattore già attivo). */
export async function verifyMfa(rawCode: string, target: Target, factorId?: string): Promise<VerifyResult> {
  const user = await signedInUser();
  const code = rawCode.replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { ok: false, error: "Il codice ha 6 cifre." };
  if (await ipRateLimited("mfa", 30, 15)) return { ok: false, error: "Troppi tentativi da questo dispositivo. Riprova tra qualche minuto." };
  const [row] = await db
    .select({ n: count() })
    .from(auditLogs)
    .where(and(eq(auditLogs.entity, "user"), eq(auditLogs.entityId, user.id), eq(auditLogs.action, "auth.mfa_failed"), gt(auditLogs.createdAt, new Date(Date.now() - FAILED_LIMIT.minutes * 60_000))));
  if ((row?.n ?? 0) >= FAILED_LIMIT.attempts) return { ok: false, error: `Troppi codici sbagliati. Riprova tra ${FAILED_LIMIT.minutes} minuti.` };

  const supabase = await supabaseServer();
  const enrolling = !user.mfa;
  // Il fattore arriva dal browser solo in attivazione: deve essere uno di quelli dell'utente stesso.
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const id = enrolling ? factors?.all.find((f) => f.id === factorId && f.status === "unverified")?.id : factors?.totp[0]?.id;
  if (!id) return { ok: false, error: "Ricomincia l'attivazione: ricarica la pagina." };
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: id, code });
  if (error) {
    await db.insert(auditLogs).values({ actor: user.id, action: "auth.mfa_failed", entity: "user", entityId: user.id });
    return { ok: false, error: "Codice non valido. Controlla che l'ora del telefono sia giusta e riprova." };
  }
  await db.insert(auditLogs).values({ actor: user.id, action: enrolling ? "auth.mfa_enrolled" : "auth.mfa_verified", entity: "user", entityId: user.id });
  redirect(AFTER[target]);
}
