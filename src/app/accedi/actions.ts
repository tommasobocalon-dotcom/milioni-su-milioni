"use server";

import { and, count, eq, gt, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { linkWithinHourlyLimit, SIGNUP_COOKIE, sendEmailVerificationLink, sendPasswordResetLink, sendVerificationEmail } from "@/lib/auth/email-links";
import { currentClaims, destroySession, enterArea, getAnySessionUser, landingPathFor, userIsAdmin, type Audience } from "@/lib/auth/session";
import { ipRateLimited } from "@/lib/security/ip-limit";
import { logError } from "@/lib/domain/log";
import { alertTeam } from "@/lib/notify";
import { TURNSTILE_ERROR, turnstileOk } from "@/lib/security/turnstile";
import { springTrap } from "@/lib/security/trap";
import { db } from "@/lib/db/client";
import { auditLogs, oauthAccounts, users } from "@/lib/db/schema";
import { normalizeEmail } from "@/lib/domain/otp";
import { LEGAL_VERSION } from "@/lib/domain/legal";
import { PASSWORD_MAX, passwordProblem } from "@/lib/domain/password";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";

/** `devLink`: in sviluppo e sul sito di prova, il link di conferma rimandato (l'email non parte davvero). */
export type AuthResult = { ok: false; error: string; field?: "name" | "email" | "password"; devLink?: string; codeEmail?: string };
/** La creazione dell'account ha in più la spunta su Termini e privacy; se va bene si aspetta la conferma dell'email. */
export type SignUpResult = AuthResult | { ok: false; error: string; field: "terms"; devLink?: undefined; codeEmail?: undefined } | { ok: true; email: string; devLink?: string; devCode?: string };

/** Anti forza bruta per email: oltre 10 password sbagliate in 15 minuti l'accesso si ferma. */
const FAILED_LIMIT = { attempts: 10, minutes: 15 };
const UNAVAILABLE = "Accesso non disponibile in questo momento. Riprova tra qualche minuto.";

async function recentFailures(email: string) {
  const since = new Date(Date.now() - FAILED_LIMIT.minutes * 60_000);
  const [row] = await db
    .select({ n: count() })
    .from(auditLogs)
    .where(and(eq(auditLogs.entity, "login"), eq(auditLogs.entityId, email), eq(auditLogs.action, "auth.login_failed"), gt(auditLogs.createdAt, since)));
  return row?.n ?? 0;
}

function parseEmail(raw: string) {
  const parsed = z.email().safeParse(normalizeEmail(raw));
  return parsed.success ? parsed.data : null;
}

/** Il browser che conosce la password dell'account: chi conferma l'email da qui entra subito (/accedi/conferma-email). */
async function markSignupBrowser(userId: string) {
  (await cookies()).set(SIGNUP_COOKIE, userId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/accedi",
    maxAge: 24 * 3600,
  });
}

export async function signIn(rawEmail: string, password: string, next?: string, audience: Audience = "client"): Promise<AuthResult> {
  const email = parseEmail(rawEmail);
  if (!email) return { ok: false, error: "Controlla l'indirizzo email", field: "email" };
  if (!password || password.length > PASSWORD_MAX) return { ok: false, error: "Inserisci la password", field: "password" };
  // Prima dei limiti: l'allarme parte anche se l'IP è già frenato. L'account non esiste, quindi poi "Email o password non corretti".
  await springTrap(email, "accesso");
  if (await ipRateLimited("login", 50, 15)) return { ok: false, error: "Troppi tentativi da questo dispositivo. Riprova tra qualche minuto." };
  const failures = await recentFailures(email);
  if (failures >= FAILED_LIMIT.attempts) {
    return { ok: false, error: `Troppi tentativi sbagliati. Riprova tra ${FAILED_LIMIT.minutes} minuti.` };
  }

  const previous = await currentClaims();
  const { data, error } = await (await supabaseServer()).auth.signInWithPassword({ email, password });

  if (error?.code === "email_not_confirmed") {
    // Password giusta, email mai confermata: si rimanda il link (al massimo 3 all'ora) e si entra dopo averlo aperto.
    const [user] = await db.select({ id: users.id, name: users.name }).from(users).where(eq(users.email, email)).limit(1);
    if (!user) return { ok: false, error: UNAVAILABLE };
    await markSignupBrowser(user.id);
    const { devLink } = await sendEmailVerificationLink({ id: user.id, email, name: user.name }, audience, next).catch((e) => {
      logError("[auth] link di conferma non rimandato:", e);
      return { devLink: undefined };
    });
    return { ok: false, error: "Prima conferma la tua email: ti abbiamo mandato di nuovo il link e un codice. Apri il link o scrivi il codice qui sotto.", devLink, codeEmail: email };
  }
  if (error && error.code !== "invalid_credentials") {
    if (error.status === 429) return { ok: false, error: "Troppi tentativi da questo dispositivo. Riprova tra qualche minuto." };
    logError("[auth] accesso con password non riuscito:", error);
    return { ok: false, error: UNAVAILABLE };
  }
  if (error || !data.session) {
    await db.insert(auditLogs).values({ actor: email, action: "auth.login_failed", entity: "login", entityId: email });
    // Con questo errore l'accesso all'email si ferma: il team lo sa subito, può essere un attacco (al massimo un'email ogni 10 minuti).
    if (failures + 1 === FAILED_LIMIT.attempts) {
      const [user] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
      await alertTeam(
        "Accesso bloccato per troppe password sbagliate",
        `${FAILED_LIMIT.attempts} password sbagliate in ${FAILED_LIMIT.minutes} minuti per ${email}${user ? "" : " (nessun account con questa email)"}: accesso fermo per ${FAILED_LIMIT.minutes} minuti.\n\nSe arrivano molti avvisi così, controllare il Firewall di Vercel (DEPLOY.md, \"Sicurezza: protezione da flood e DDoS\").`,
      );
    }
    return { ok: false, error: "Email o password non corretti" };
  }
  await enterArea(audience, data.session.access_token, previous);
  redirect(await landingPathFor(data.user.id, audience, next));
}

export async function signUp(
  rawName: string,
  rawEmail: string,
  password: string,
  next?: string,
  audience: Audience = "client",
  turnstileToken?: string,
  acceptedTerms = false,
): Promise<SignUpResult> {
  const name = rawName.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 80) return { ok: false, error: "Scrivi nome e cognome", field: "name" };
  const email = parseEmail(rawEmail);
  if (!email) return { ok: false, error: "Controlla l'indirizzo email", field: "email" };
  const problem = passwordProblem(password);
  if (problem) return { ok: false, error: problem, field: "password" };
  if (acceptedTerms !== true) return { ok: false, error: "Per creare l'account devi accettare i Termini e l'Informativa privacy", field: "terms" };
  await springTrap(email, "registrazione");
  if (await ipRateLimited("signup", 20, 60)) return { ok: false, error: "Troppi tentativi da questo dispositivo. Riprova tra qualche minuto." };
  if (!(await turnstileOk(turnstileToken))) return { ok: false, error: TURNSTILE_ERROR };

  const exists: AuthResult = { ok: false, error: "Esiste già un account con questa email: accedi", field: "email" };
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing) {
    // Chi è nato con Google lo ritrova con Google.
    const [social] = await db.select({ provider: oauthAccounts.provider }).from(oauthAccounts).where(eq(oauthAccounts.userId, existing.id)).limit(1);
    return social ? { ...exists, error: `Esiste già un account con questa email: accedi con ${social.provider === "google" ? "Google" : "Apple"}` } : exists;
  }

  const admin = supabaseAdmin();
  if (!admin) return { ok: false, error: UNAVAILABLE };
  // Un utente di Supabase con questa email ma senza la nostra riga in users non è nato dal sito: qualcuno può averlo
  // creato direttamente su Supabase (la chiave pubblica è nel browser) con una password sua, che la registrazione
  // lascerebbe valida. Si cancella e si ricrea con la password di chi si registra adesso.
  const orphans = await db.execute<{ id: string }>(sql`select id from auth.users where lower(email) = ${email}`);
  for (const { id } of orphans) {
    const { error: removeError } = await admin.auth.admin.deleteUser(id);
    if (removeError) {
      logError("[auth] utente di Supabase senza account non cancellato:", removeError);
      return { ok: false, error: UNAVAILABLE };
    }
  }
  // L'utente nasce in Supabase non confermato, con la password scelta: si entra solo dopo aver aperto il link.
  const { data, error } = await admin.auth.admin.generateLink({ type: "signup", email, password, options: { data: { name } } });
  if (error?.code === "email_exists") return exists;
  if (error) {
    logError("[auth] registrazione non riuscita:", error);
    return { ok: false, error: UNAVAILABLE };
  }
  const id = data.user.id;
  const [created] = await db.insert(users).values({ id, email, name }).onConflictDoNothing().returning({ id: users.id });
  if (!created) return exists;
  await db.insert(auditLogs).values({ actor: email, action: "auth.signup", entity: "user", entityId: id, data: { terms: LEGAL_VERSION } });
  await markSignupBrowser(id);
  await linkWithinHourlyLimit(id, "email_verify");
  // Un intoppo del provider email non blocca la registrazione: al primo accesso il link si rimanda.
  const dev = await sendVerificationEmail({ id, email, name }, data.properties, audience, next).catch((e) => {
    logError("[auth] email di conferma non inviata:", e);
    return {};
  });
  return { ok: true, email, ...dev };
}

/** Esce dall'accesso clienti (Area cliente). */
export async function logout() {
  await destroySession("client");
  redirect("/accedi");
}

/** Esce dall'accesso aziende (Area Partner). */
export async function logoutBusiness() {
  await destroySession("business");
  redirect("/accedi/azienda");
}

export type LinkResult = { ok: true; devLink?: string } | AuthResult;

/** "Password dimenticata": stessa risposta che l'email sia iscritta o no. */
export async function requestPasswordReset(rawEmail: string, turnstileToken?: string, audience: Audience = "client"): Promise<LinkResult> {
  const email = parseEmail(rawEmail);
  if (!email) return { ok: false, error: "Controlla l'indirizzo email", field: "email" };
  await springTrap(email, "recupero password");
  if (await ipRateLimited("password_reset", 10, 60)) return { ok: false, error: "Troppe richieste da questo dispositivo. Riprova tra un'ora." };
  if (!(await turnstileOk(turnstileToken))) return { ok: false, error: TURNSTILE_ERROR };
  const { devLink } = await sendPasswordResetLink(email, audience);
  return { ok: true, devLink };
}

/** Nuova password dal link: vale una volta sola, chiude le sessioni aperte altrove e fa entrare nell'area da cui si è partiti. */
export async function resetPassword(token: string, password: string, audience: Audience = "client"): Promise<AuthResult> {
  const problem = passwordProblem(password);
  if (problem) return { ok: false, error: problem, field: "password" };
  const admin = supabaseAdmin();
  if (!admin) return { ok: false, error: UNAVAILABLE };
  const previous = await currentClaims();
  const supabase = await supabaseServer();
  const { data, error } = await supabase.auth.verifyOtp({ type: "recovery", token_hash: token });
  if (error || !data.user?.email) return { ok: false, error: "Il link non è più valido: chiedine uno nuovo." };
  const { id: userId, email } = data.user;
  // Dall'amministrazione: niente rifiuto "uguale a quella di prima", che costringerebbe a chiedere un altro link.
  // Supabase chiude tutte le sessioni dell'account, anche quella appena aperta dal link: si rientra con la password nuova.
  const { error: updateError } = await admin.auth.admin.updateUserById(userId, { password });
  const { data: signedIn, error: signInError } = updateError ? { data: null, error: updateError } : await supabase.auth.signInWithPassword({ email, password });
  if (signInError || !signedIn?.session) {
    logError("[auth] nuova password non salvata:", signInError);
    // La sessione aperta dal link non deve restare: niente area aperta, ma neanche un accesso a metà.
    await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    return { ok: false, error: UNAVAILABLE };
  }
  await db.transaction(async (tx) => {
    // Chi apre il link dimostra di avere l'email: la consideriamo confermata (Supabase fa lo stesso).
    await tx.update(users).set({ emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, now())` }).where(eq(users.id, userId));
    await tx.insert(auditLogs).values({ actor: userId, action: "auth.password_reset", entity: "user", entityId: userId });
  });
  // Gestionale su un indirizzo suo (ADMIN_URL): la sessione del sito lì non vale, l'admin rientra dal suo accesso.
  if (audience === "client" && process.env.ADMIN_URL && (await userIsAdmin(userId))) redirect(`${new URL(process.env.ADMIN_URL).origin}/admin/accedi`);
  await enterArea(audience, signedIn.session.access_token, previous);
  redirect(await landingPathFor(userId, audience));
}

/** Rimanda il link di conferma dell'email a chi è dentro e non l'ha ancora confermata. */
export async function resendEmailVerification(): Promise<LinkResult> {
  const user = await getAnySessionUser();
  if (!user) redirect("/accedi");
  const [row] = await db.select({ verified: users.emailVerifiedAt }).from(users).where(eq(users.id, user.id)).limit(1);
  if (row?.verified) return { ok: true };
  const { devLink } = await sendEmailVerificationLink(user);
  return { ok: true, devLink };
}
