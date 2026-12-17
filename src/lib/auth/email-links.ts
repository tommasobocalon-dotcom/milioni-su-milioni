import "server-only";
import { and, count, eq, gt, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { auditLogs, users } from "@/lib/db/schema";
import type { Audience } from "@/lib/auth/session";
import { sendEmail, showDevLinks } from "@/lib/notify";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * Link via email con i token di Supabase Auth (`generateLink`): Supabase non manda niente, le email sono nostre
 * (testi in italiano, Brevo, link a schermo in sviluppo). Nell'indirizzo va `hashed_token`, che le nostre pagine
 * passano a `verifyOtp`. Ogni nuovo link dello stesso tipo annulla il precedente. Piano in PIANO-SUPABASE-AUTH.md.
 */

/**
 * Cookie del browser in cui si è scelta la password (registrazione o accesso con email non confermata), con l'id
 * dell'utente: chi conferma l'email da lì entra subito, da un altro browser deve scegliere la password.
 */
export const SIGNUP_COOKIE = "geco_iscrizione";

/** Massimo di link dello stesso tipo per persona in un'ora: niente caselle email bombardate. */
const PER_HOUR = 3;
const ACTION = { email_verify: "auth.link_email_verify", password_reset: "auth.link_password_reset" } as const;

const appUrl = () => process.env.APP_URL ?? "http://localhost:3000";
const areaParam = (audience: Audience) => (audience === "business" ? "&per=azienda" : "");

function admin() {
  const a = supabaseAdmin();
  if (!a) throw new Error("Supabase Auth non configurato");
  return a;
}

/** Vero se si può mandare un altro link di questo tipo (e lo registra); falso oltre il limite dell'ora. */
export async function linkWithinHourlyLimit(userId: string, purpose: keyof typeof ACTION): Promise<boolean> {
  const [row] = await db
    .select({ n: count() })
    .from(auditLogs)
    .where(and(eq(auditLogs.entity, "user"), eq(auditLogs.entityId, userId), eq(auditLogs.action, ACTION[purpose]), gt(auditLogs.createdAt, new Date(Date.now() - 3600_000))));
  if ((row?.n ?? 0) >= PER_HOUR) return false;
  await db.insert(auditLogs).values({ actor: userId, action: ACTION[purpose], entity: "user", entityId: userId });
  return true;
}

/**
 * Il link di recupero è ancora buono? Serve per mostrare il modulo o l'avviso "link scaduto" prima di usarlo (usarlo
 * lo consuma). Legge il token che Supabase tiene in auth.one_time_tokens: vale un'ora (otp_expiry).
 */
export async function recoveryTokenValid(tokenHash: string): Promise<boolean> {
  const { rows } = await db.execute(
    sql`select 1 from auth.one_time_tokens where token_hash = ${tokenHash} and token_type = 'recovery_token' and created_at > (now() at time zone 'utc') - interval '1 hour'`,
  );
  return rows.length > 0;
}

/** Per lo sviluppo e il sito di prova: il link da mostrare a schermo, visto che l'email non parte davvero. */
export type DevLink = { devLink?: string };

/** Link di recupero (Supabase) per un utente: null se ne sono già partiti troppi nell'ultima ora. */
async function recoveryPath(userId: string, email: string, audience: Audience): Promise<string | null> {
  if (!(await linkWithinHourlyLimit(userId, "password_reset"))) return null;
  const { data, error } = await admin().auth.admin.generateLink({ type: "recovery", email });
  if (error) throw error;
  return `/accedi/nuova-password?token=${data.properties.hashed_token}${areaParam(audience)}`;
}

/** `audience`: da quale accesso è partita la richiesta; dopo la nuova password si entra nella stessa area. */
export async function sendPasswordResetLink(email: string, audience: Audience = "client"): Promise<DevLink> {
  const [user] = await db.select({ id: users.id, name: users.name }).from(users).where(eq(users.email, email)).limit(1);
  if (!user) return {};
  const path = await recoveryPath(user.id, email, audience);
  if (!path) return {};
  const link = `${appUrl()}${path}`;
  await sendEmail(
    email,
    "Scegli una nuova password per GecoItalia",
    `Ciao ${user.name},\n\nqualcuno (speriamo tu) ha chiesto di cambiare la password del tuo account GecoItalia.\n` +
      `Scegline una nuova entro un'ora:\n\n${link}\n\n` +
      `Se non sei stato tu, ignora questa email: la password resta quella di prima.`,
  );
  return showDevLinks() ? { devLink: link } : {};
}

/** Link per scegliere la password, da usare subito (non per email): null se ne sono già partiti troppi. */
export async function passwordSetupPath(userId: string, audience: Audience = "client"): Promise<string | null> {
  const { data } = await admin().auth.admin.getUserById(userId);
  return data.user?.email ? recoveryPath(userId, data.user.email, audience) : null;
}

/**
 * Email con il link di conferma e lo stesso token come codice (`properties` di `generateLink({ type: "signup" })`): chi
 * legge la posta sul telefono scrive il codice sulla pagina rimasta aperta sul computer e continua da lì.
 */
export async function sendVerificationEmail(
  user: { id: string; email: string; name: string },
  token: { hashed_token: string; email_otp: string },
  audience: Audience = "client",
  next?: string,
): Promise<DevLink & { devCode?: string }> {
  const link = `${appUrl()}/accedi/conferma-email?token=${token.hashed_token}${areaParam(audience)}${next ? `&next=${encodeURIComponent(next)}` : ""}`;
  await sendEmail(
    user.email,
    "Conferma la tua email su GecoItalia",
    `Ciao ${user.name},\n\nconferma che questo indirizzo è tuo (il link vale un'ora):\n\n${link}\n\n` +
      `Hai lasciato la pagina aperta su un altro dispositivo, per esempio il computer? Scrivi lì questo codice:\n\n${token.email_otp}\n\n` +
      `Se non hai creato un account su GecoItalia, ignora questa email.`,
  );
  return showDevLinks() ? { devLink: link, devCode: token.email_otp } : {};
}

/** Rimanda il link di conferma a un account non ancora confermato (la password resta quella scelta). */
export async function sendEmailVerificationLink(user: { id: string; email: string; name: string }, audience: Audience = "client", next?: string): Promise<DevLink> {
  if (!(await linkWithinHourlyLimit(user.id, "email_verify"))) return {};
  // Senza password Supabase rifà solo il link e lascia quella scelta (provato il 2/12/2026); i tipi la chiedono comunque.
  const { data, error } = await admin().auth.admin.generateLink({ type: "signup", email: user.email } as { type: "signup"; email: string; password: string });
  // Già confermato (o sparito da Supabase): niente da mandare.
  if (error) return {};
  return sendVerificationEmail(user, data.properties, audience, next);
}
