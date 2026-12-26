import { eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { acceptGoogleLogin, GOOGLE_COOKIE, googleIdToken, OAuthError } from "@/lib/auth/google";
import { currentClaims, endAuthSession, enterArea, landingPathFor } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { logError } from "@/lib/domain/log";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";

const LOGIN = "/accedi";

/**
 * Ritorno da Google (vedi /auth/google): controllato `state`, si scambia il codice con il token di Google e il token
 * con la sessione di Supabase (signInWithIdToken, che verifica firma, destinatario e nonce), poi le nostre regole
 * (acceptGoogleLogin) decidono se vale. Solo dopo si apre l'area clienti: fino a quel momento la sessione non basta
 * per entrare (serve anche il cookie dell'area). Se non vale, la sessione si chiude subito.
 */
export async function GET(request: NextRequest, ctx: { params: Promise<{ provider: string }> }) {
  const [state, nonce, terms, nextRaw] = request.cookies.get(GOOGLE_COOKIE)?.value.split(".") ?? [];
  const next = nextRaw ? Buffer.from(nextRaw, "base64url").toString() : undefined;
  // Il cookie del giro con Google vale una volta sola: via a ogni uscita. Tornando al login la pagina richiesta resta.
  const go = (to: string) => {
    const path = next && to.startsWith(`${LOGIN}?`) ? `${to}&next=${encodeURIComponent(next)}` : to;
    const res = NextResponse.redirect(new URL(path, request.url), 303);
    res.cookies.delete({ name: GOOGLE_COOKIE, path: "/auth/google" });
    return res;
  };
  if ((await ctx.params).provider !== "google") return go(LOGIN);
  const q = request.nextUrl.searchParams;
  if (q.get("error")) return go(`${LOGIN}?errore=google-${q.get("error") === "access_denied" ? "denied" : "token"}`);
  // Senza il cookie (altro browser, più di 10 minuti) o con uno state diverso il giro non è partito da qui.
  const code = q.get("code");
  if (!code || !state || !nonce || q.get("state") !== state) return go(`${LOGIN}?errore=google-state`);

  const idToken = await googleIdToken(code, request);
  if (!idToken) return go(`${LOGIN}?errore=google-token`);
  const previous = await currentClaims();
  const supabase = await supabaseServer();
  const { data, error } = await supabase.auth.signInWithIdToken({ provider: "google", token: idToken, nonce });
  if (error || !data.session) {
    logError("[auth] ritorno da Google non riuscito:", error);
    return go(`${LOGIN}?errore=google-token`);
  }

  const sessionId = JSON.parse(Buffer.from(data.session.access_token.split(".")[1], "base64url").toString()).session_id as string;
  try {
    await acceptGoogleLogin(data.user, sessionId, terms === "1");
  } catch (e) {
    await endAuthSession(sessionId);
    await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    // Un account nato adesso da Supabase e rifiutato non deve restare (non ha la riga in users).
    const [row] = await db.select({ id: users.id }).from(users).where(eq(users.id, data.user.id)).limit(1);
    if (!row) await supabaseAdmin()?.auth.admin.deleteUser(data.user.id);
    if (!(e instanceof OAuthError)) logError("[auth] accesso con Google non riuscito:", e);
    const code = e instanceof OAuthError ? e.code : "token";
    // Senza la spunta si torna su "Crea account", dove c'è la casella da spuntare prima di riprovare con Google.
    return go(`${LOGIN}?${code === "terms" ? "modo=registrati&" : ""}errore=google-${code}`);
  }
  await enterArea("client", data.session.access_token, previous);
  return go(await landingPathFor(data.user.id, "client", next));
}
