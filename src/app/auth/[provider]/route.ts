import { NextResponse, type NextRequest } from "next/server";
import { logError } from "@/lib/domain/log";
import { supabaseConfigured, supabaseServer } from "@/lib/supabase/server";

const LOGIN = "/accedi";

/** Google è attivo nel progetto Supabase? (impostazioni pubbliche di Auth) Senza, il clic darebbe una pagina d'errore di Supabase. */
async function googleEnabled(): Promise<boolean> {
  if (!supabaseConfigured()) return false;
  const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
    headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY! },
    cache: "no-store",
  }).catch(() => null);
  const settings = (await res?.json().catch(() => null)) as { external?: { google?: boolean } } | null;
  return settings?.external?.google === true;
}

/**
 * "Continua con Google": via Supabase Auth (PKCE, il verificatore resta in un cookie). Solo per l'area clienti: un
 * vecchio link con ?per=azienda torna all'accesso aziende, dove si entra con email e password. Apple non c'è ancora.
 */
export async function GET(request: NextRequest, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  const go = (path: string) => NextResponse.redirect(new URL(path, request.url), 303);
  if (request.nextUrl.searchParams.get("per") === "azienda") return go("/accedi/azienda");
  if (provider !== "google" && provider !== "apple") return go(LOGIN);
  if (provider === "apple" || !(await googleEnabled())) return go(`${LOGIN}?errore=${provider}-config`);

  const { data, error } = await (await supabaseServer()).auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${process.env.APP_URL ?? request.nextUrl.origin}/auth/google/callback`,
      // openid: Google manda l'id_token, da cui Supabase prende anche il dominio Workspace (hd) che ci serve.
      scopes: "openid",
      queryParams: { prompt: "select_account" },
      skipBrowserRedirect: true,
    },
  });
  if (error || !data.url) {
    logError("[auth] accesso con Google non avviato:", error);
    return go(`${LOGIN}?errore=google-token`);
  }
  return NextResponse.redirect(data.url, 303);
}
