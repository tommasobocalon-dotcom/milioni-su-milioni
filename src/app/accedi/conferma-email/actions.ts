"use server";

import { randomBytes } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { passwordSetupPath, SIGNUP_COOKIE } from "@/lib/auth/email-links";
import { currentClaims, enterArea, getSessionUser, landingPathFor, type Audience } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { auditLogs, users } from "@/lib/db/schema";
import { logError } from "@/lib/domain/log";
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
  await db.transaction(async (tx) => {
    await tx.update(users).set({ emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, now())` }).where(eq(users.id, userId));
    await tx.insert(auditLogs).values({ actor: userId, action: "auth.email_verified", entity: "user", entityId: userId });
  });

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
