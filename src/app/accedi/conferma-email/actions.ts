"use server";

import { randomBytes } from "node:crypto";
import { and, count, eq, gt, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { passwordSetupPath, SIGNUP_COOKIE } from "@/lib/auth/email-links";
import { currentClaims, enterArea, getSessionUser, landingPathFor, type Audience } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { auditLogs, users } from "@/lib/db/schema";
import { logError } from "@/lib/domain/log";
import { normalizeEmail } from "@/lib/domain/otp";
import { ipRateLimited } from "@/lib/security/ip-limit";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * Conferma dell'email dal pulsante di /accedi/conferma-email (token di Supabase, vale un'ora e una volta sola). Al clic
 * e non all'apertura del link: gli antivirus delle caselle aziendali aprono i link da soli e consumerebbero il token.
 *
 * Chi registra un account con l'email di un altro sceglie anche la password: se il vero proprietario conferma,
 * l'account diventerebbe confermato con la password di chi l'ha preparato. Quindi si entra subito solo dal browser
 * in cui la password è stata scelta (cookie geco_iscrizione); da un altro browser la password si annulla e la sceglie
 * chi ha davvero la casella. Chi conferma dallo stesso browser con cui si è registrato non vede differenze.
 */
export async function confirmEmail(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const audience: Audience = formData.get("per") === "azienda" ? "business" : "client";
  const next = String(formData.get("next") ?? "") || undefined;

  const previous = await currentClaims();
  const supabase = await supabaseServer();
  const store = await cookies();

  const { data, error } = token ? await supabase.auth.verifyOtp({ type: "email", token_hash: token }) : { data: null, error: true };
  if (error || !data?.session || !data.user) {
    // Link già usato o scaduto. Chi è già dentro torna nella sua area.
    const client = await getSessionUser("client");
    const business = client ? null : await getSessionUser("business");
    if (client) redirect(await landingPathFor(client.id, "client"));
    if (business) redirect(await landingPathFor(business.id, "business"));
    redirect("/accedi?avviso=link-scaduto");
  }

  const userId = data.user.id;
  await markVerified(userId);

  if (store.get(SIGNUP_COOKIE)?.value === userId) {
    store.delete({ name: SIGNUP_COOKIE, path: "/accedi" });
    await enterArea(audience, data.session.access_token, previous);
    redirect(await landingPathFor(userId, audience, next));
  }

  // Altro browser: la password di prima non vale più, nessuna sessione resta aperta e la password la sceglie chi ha
  // la casella (se l'annullamento non riesce, il link per sceglierla la sostituisce subito).
  {
    const { error: clearError } = await supabaseAdmin()!.auth.admin.updateUserById(userId, { password: randomBytes(32).toString("base64url") });
    if (clearError) logError("[auth] password non annullata dopo la conferma:", clearError);
    await db.insert(auditLogs).values({ actor: userId, action: "auth.password_cleared_on_verify", entity: "user", entityId: userId });
  }
  await db.execute(sql`delete from auth.sessions where user_id = ${userId}`);
  await supabase.auth.signOut({ scope: "local" }).catch(() => {});
  redirect((await passwordSetupPath(userId, audience)) ?? "/accedi/password");
}

async function markVerified(userId: string) {
  await db.transaction(async (tx) => {
    await tx.update(users).set({ emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, now())` }).where(eq(users.id, userId));
    await tx.insert(auditLogs).values({ actor: userId, action: "auth.email_verified", entity: "user", entityId: userId });
  });
}

/** Codici sbagliati per account in un'ora: oltre, serve il link o un codice nuovo (accedendo di nuovo). */
const CODE_FAILED_LIMIT = 5;

/**
 * Conferma col codice dell'email, scritto nella pagina rimasta aperta (chi legge la posta sul telefono e continua dal
 * computer). Vale solo nel browser in cui si è scelta la password (cookie geco_iscrizione), come il link che fa entrare
 * subito: chi ha solo la casella usa il link, che da un altro browser fa scegliere la password.
 */
export async function confirmEmailCode(rawEmail: string, rawCode: string, audience: Audience = "client", next?: string): Promise<{ error: string }> {
  const email = normalizeEmail(rawEmail);
  const code = rawCode.replace(/\s/g, "");
  if (!/^\d{6,10}$/.test(code)) return { error: "Scrivi il codice di 6 cifre che trovi nell'email" };
  if (await ipRateLimited("email_code", 30, 15)) return { error: "Troppi tentativi da questo dispositivo. Riprova tra qualche minuto." };

  const store = await cookies();
  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (!user || store.get(SIGNUP_COOKIE)?.value !== user.id) {
    return { error: "Il codice vale solo nel browser in cui hai scelto la password. Da qui apri il link dell'email." };
  }
  const [failed] = await db
    .select({ n: count() })
    .from(auditLogs)
    .where(and(eq(auditLogs.entity, "user"), eq(auditLogs.entityId, user.id), eq(auditLogs.action, "auth.email_code_failed"), gt(auditLogs.createdAt, new Date(Date.now() - 3600_000))));
  if ((failed?.n ?? 0) >= CODE_FAILED_LIMIT) return { error: "Troppi codici sbagliati. Apri il link dell'email oppure accedi di nuovo per riceverne uno nuovo." };

  const previous = await currentClaims();
  const { data, error } = await (await supabaseServer()).auth.verifyOtp({ email, token: code, type: "email" });
  if (error || !data.session || data.user?.id !== user.id) {
    await db.insert(auditLogs).values({ actor: user.id, action: "auth.email_code_failed", entity: "user", entityId: user.id });
    return { error: "Codice sbagliato o scaduto. Controlla l'ultima email che ti abbiamo mandato." };
  }

  await markVerified(user.id);
  store.delete({ name: SIGNUP_COOKIE, path: "/accedi" });
  await enterArea(audience, data.session.access_token, previous);
  redirect(await landingPathFor(user.id, audience, next));
}
