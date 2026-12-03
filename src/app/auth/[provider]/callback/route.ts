import { eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { acceptGoogleLogin, OAuthError } from "@/lib/auth/google";
import { currentClaims, endAuthSession, enterArea, landingPathFor } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { logError } from "@/lib/domain/log";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";

const LOGIN = "/accedi";

/**
 * Ritorno da Google (via Supabase Auth): si scambia il codice con la sessione, poi le nostre regole
 * (acceptGoogleLogin) decidono se vale. Solo dopo si apre l'area clienti: fino a quel momento la sessione non basta
 * per entrare (serve anche il cookie dell'area). Se non vale, la sessione si chiude subito.
 */
export async function GET(request: NextRequest, ctx: { params: Promise<{ provider: string }> }) {
  const go = (path: string) => NextResponse.redirect(new URL(path, request.url), 303);
  if ((await ctx.params).provider !== "google") return go(LOGIN);
  const q = request.nextUrl.searchParams;
  if (q.get("error")) return go(`${LOGIN}?errore=google-${q.get("error") === "access_denied" ? "denied" : "token"}`);
  const code = q.get("code");
  if (!code) return go(`${LOGIN}?errore=google-state`);

  const previous = await currentClaims();
  const supabase = await supabaseServer();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.session) {
    // Senza il verificatore PKCE (altro browser, cookie scaduto) Supabase rifiuta lo scambio.
    const lost = !!error && /code verifier|flow state/i.test(error.message);
    if (!lost) logError("[auth] ritorno da Google non riuscito:", error);
    return go(`${LOGIN}?errore=google-${lost ? "state" : "token"}`);
  }

  const sessionId = JSON.parse(Buffer.from(data.session.access_token.split(".")[1], "base64url").toString()).session_id as string;
  try {
    await acceptGoogleLogin(data.user, sessionId);
  } catch (e) {
    await endAuthSession(sessionId);
    await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    // Un account nato adesso da Supabase e rifiutato non deve restare (non ha la riga in users).
    const [row] = await db.select({ id: users.id }).from(users).where(eq(users.id, data.user.id)).limit(1);
    if (!row) await supabaseAdmin()?.auth.admin.deleteUser(data.user.id);
    if (!(e instanceof OAuthError)) logError("[auth] accesso con Google non riuscito:", e);
    return go(`${LOGIN}?errore=google-${e instanceof OAuthError ? e.code : "token"}`);
  }
  await enterArea("client", data.session.access_token, previous);
  return go(await landingPathFor(data.user.id, "client"));
}
