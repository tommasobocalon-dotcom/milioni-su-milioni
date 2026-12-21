import "server-only";
import type { User } from "@supabase/supabase-js";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { auditLogs, oauthAccounts, users } from "@/lib/db/schema";
import { logError } from "@/lib/domain/log";
import { LEGAL_VERSION } from "@/lib/domain/legal";
import { normalizeEmail } from "@/lib/domain/otp";

/**
 * Accesso con Google, solo per l'area clienti: il giro con Google passa dal nostro dominio, la sessione la apre Supabase
 * Auth dal token di Google (signInWithIdToken). Supabase collega da solo Google a un account con la stessa email; qui, al ritorno e prima che si apra l'area, rimettiamo le
 * nostre regole. I codici d'errore sono quelli mostrati da /accedi (?errore=google-<codice>).
 */
export class OAuthError extends Error {
  constructor(public code: "config" | "denied" | "state" | "token" | "email" | "link" | "terms") {
    super(`OAuth: ${code}`);
  }
}

/** Cookie con `state` e `nonce` del giro con Google (src/app/auth/[provider]), valido 10 minuti. */
export const GOOGLE_COOKIE = "geco_google";

/** Indirizzo di ritorno da Google: va registrato uguale tra gli URI autorizzati del client OAuth su Google Cloud. */
export function googleRedirectUri(request: { nextUrl: { origin: string } }): string {
  return `${process.env.APP_URL ?? request.nextUrl.origin}/auth/google/callback`;
}

/** Scambia il codice del ritorno con l'id_token di Google (lo verifica poi Supabase). null se Google rifiuta. */
export async function googleIdToken(code: string, request: { nextUrl: { origin: string } }): Promise<string | null> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      redirect_uri: googleRedirectUri(request),
      grant_type: "authorization_code",
    }),
    cache: "no-store",
  }).catch(() => null);
  const body = (await res?.json().catch(() => null)) as { id_token?: string; error?: string } | null;
  if (!res?.ok || !body?.id_token) {
    logError("[auth] codice di Google non scambiato:", body?.error ?? res?.status);
    return null;
  }
  return body.id_token;
}

/**
 * Google garantisce chi possiede la casella oggi solo per Gmail e per i domini aziendali (Workspace, claim `hd`):
 * per un'email esterna `email_verified` resta vero anche se nel frattempo la casella è passata a un'altra persona.
 */
export function googleEmailAuthoritative(email: string, hostedDomain: unknown): boolean {
  return (typeof hostedDomain === "string" && hostedDomain !== "") || /@(gmail|googlemail)\.com$/i.test(email);
}

/**
 * Dopo `exchangeCodeForSession`: decide se la sessione appena aperta da Supabase può valere. Lancia OAuthError se no
 * (chi chiama chiude la sessione). Casi:
 * - account nuovo: solo se il giro è partito da "Crea account" con la spunta su Termini e informativa (`acceptedTerms`,
 *   portata dal cookie del giro), altrimenti OAuthError("terms"); nasce la riga in `users` con lo stesso id, email
 *   confermata e versione dei termini accettata;
 * - Google già collegato in passato: niente da fare;
 * - account esistente collegato adesso: solo con Gmail o Workspace, altrimenti si toglie l'identità Google e si
 *   entra con email e password. Se l'email non era mai stata confermata, chi l'aveva registrato potrebbe averlo fatto
 *   con l'email di un altro per entrarci dopo: via la password e le altre sessioni (se era sua, la rimette con
 *   "Password dimenticata"). `sessionId`: la sessione appena aperta, che resta.
 */
export async function acceptGoogleLogin(user: User, sessionId: string, acceptedTerms = false): Promise<void> {
  const identity = user.identities?.find((i) => i.provider === "google");
  const email = normalizeEmail(user.email ?? "");
  if (!identity) throw new OAuthError("token");
  if (!email || !user.email_confirmed_at) throw new OAuthError("email");
  const data = identity.identity_data ?? {};
  const subject = String(data.sub ?? data.provider_id ?? identity.id);

  const refused = await db.transaction(async (tx) => {
    const [row] = await tx.select({ verifiedAt: users.emailVerifiedAt }).from(users).where(eq(users.id, user.id)).limit(1);
    if (!row) {
      if (!acceptedTerms) throw new OAuthError("terms");
      const name = String(data.full_name ?? data.name ?? "").trim() || email.split("@")[0];
      const [created] = await tx.insert(users).values({ id: user.id, email, name, emailVerifiedAt: new Date(), termsAcceptedAt: new Date(), termsVersion: LEGAL_VERSION }).onConflictDoNothing().returning({ id: users.id });
      // Email già usata da un account che in Supabase Auth non c'è: niente collegamento automatico.
      if (!created) return true;
      // L'utente di Supabase può essere nato fuori dal sito (direttamente su Supabase, con una password di qualcun
      // altro) e solo adesso collegato a Google: valgono solo Google e le sessioni aperte da qui.
      await tx.execute(sql`update auth.users set encrypted_password = '' where id = ${user.id}`);
      await tx.execute(sql`delete from auth.sessions where user_id = ${user.id} and id <> ${sessionId}`);
      await tx.insert(oauthAccounts).values({ provider: "google", providerUserId: subject, userId: user.id }).onConflictDoNothing();
      await tx.insert(auditLogs).values({ actor: email, action: "auth.oauth_signup", entity: "user", entityId: user.id, data: { provider: "google", terms: LEGAL_VERSION } });
      return false;
    }
    const [linked] = await tx
      .select({ userId: oauthAccounts.userId })
      .from(oauthAccounts)
      .where(and(eq(oauthAccounts.provider, "google"), eq(oauthAccounts.providerUserId, subject), eq(oauthAccounts.userId, user.id)))
      .limit(1);
    if (linked) return false;
    const hostedDomain = (data.custom_claims as { hd?: unknown } | undefined)?.hd;
    if (!googleEmailAuthoritative(email, hostedDomain)) {
      // L'identità Google si toglie (resta scritto anche se poi la richiesta si interrompe): si entra con email e password.
      await tx.execute(sql`delete from auth.identities where id = ${identity.identity_id}`);
      await tx.insert(auditLogs).values({ actor: email, action: "auth.oauth_link_refused", entity: "user", entityId: user.id, data: { provider: "google" } });
      return true;
    }
    if (!row.verifiedAt) {
      await tx.execute(sql`update auth.users set encrypted_password = '' where id = ${user.id}`);
      await tx.execute(sql`delete from auth.sessions where user_id = ${user.id} and id <> ${sessionId}`);
      await tx.update(users).set({ passwordHash: null, emailVerifiedAt: new Date() }).where(eq(users.id, user.id));
    }
    await tx.insert(oauthAccounts).values({ provider: "google", providerUserId: subject, userId: user.id }).onConflictDoNothing();
    await tx.insert(auditLogs).values({
      actor: email,
      action: "auth.oauth_linked",
      entity: "user",
      entityId: user.id,
      data: { provider: "google", ...(!row.verifiedAt && { unconfirmedAccountReset: true }) },
    });
    return false;
  });
  if (refused) throw new OAuthError("link");
}
