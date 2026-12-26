import { createHash, randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { GOOGLE_COOKIE, googleRedirectUri } from "@/lib/auth/google";
import { safeNextPath } from "@/lib/domain/format";
import { supabaseConfigured } from "@/lib/supabase/server";

const LOGIN = "/accedi";

/**
 * "Continua con Google", solo per l'area clienti: un vecchio link con ?per=azienda torna all'accesso aziende, dove si
 * entra con email e password. Apple non c'è ancora. Dal 4/12/2026 il giro con Google parte e torna su gecoitalia.it
 * (prima passava da Supabase, e Google mostrava "Continua su <progetto>.supabase.co"): al ritorno il token di Google
 * apre la sessione in Supabase con signInWithIdToken. `state` contro i link preparati da altri, `nonce` contro i token
 * riusati: tutti e due in un cookie di 10 minuti; a Google va l'impronta SHA-256 del nonce, a Supabase il nonce.
 * `?termini=1` arriva solo da "Crea account" con la spunta su Termini e informativa: va nel cookie, e senza quella un
 * account nuovo non nasce (acceptGoogleLogin). Nel cookie va anche `next`, la pagina a cui tornare dopo l'accesso.
 */
export async function GET(request: NextRequest, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  const go = (path: string) => NextResponse.redirect(new URL(path, request.url), 303);
  if (request.nextUrl.searchParams.get("per") === "azienda") return go("/accedi/azienda");
  if (provider !== "google" && provider !== "apple") return go(LOGIN);
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (provider === "apple" || !clientId || !process.env.GOOGLE_CLIENT_SECRET || !supabaseConfigured()) return go(`${LOGIN}?errore=${provider}-config`);

  const state = randomBytes(24).toString("base64url");
  const nonce = randomBytes(24).toString("base64url");
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: googleRedirectUri(request),
    response_type: "code",
    scope: "openid email profile",
    state,
    nonce: createHash("sha256").update(nonce).digest("hex"),
    prompt: "select_account",
  }).toString();
  const res = NextResponse.redirect(url, 303);
  const terms = request.nextUrl.searchParams.get("termini") === "1" ? "1" : "0";
  const next = safeNextPath(request.nextUrl.searchParams.get("next"))?.slice(0, 500) ?? "";
  res.cookies.set(GOOGLE_COOKIE, `${state}.${nonce}.${terms}.${Buffer.from(next).toString("base64url")}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/auth/google",
    maxAge: 600,
  });
  return res;
}
