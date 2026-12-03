import { createServerClient, type CookieMethodsServer, type SetAllCookies } from "@supabase/ssr";

/** IP di chi naviga dietro al proxy di Vercel (come clientIp in src/lib/security/ip-limit.ts, che però porta con sé il database). */
export const forwardedIp = (h: Headers) => h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip")?.trim() || "";

/**
 * Client di Supabase Auth con i cookie della sessione, per src/lib/supabase/server.ts e src/proxy.ts (qui niente
 * next/headers né server-only, che il proxy non può importare). Le chiamate partono dal server, quindi per Supabase
 * arrivano tutte dallo stesso indirizzo e i suoi limiti per IP (accessi, verifiche dei link) varrebbero per tutti
 * insieme: passiamo l'IP vero di chi naviga in `Sb-Forwarded-For`, che Supabase accetta solo con la chiave segreta e
 * con l'opzione attiva nel pannello (DEPLOY.md). Il client resta sul server e serve solo per gli accessi, mai per le tabelle.
 */
/** 30 giorni come il cookie dell'area e come dice l'informativa (Cookie tecnici), non i 400 di Supabase. */
const MAX_AGE = 30 * 24 * 3600;

export function supabaseWithCookies(cookieMethods: CookieMethodsServer, ip: string) {
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
  const setAll = cookieMethods.setAll;
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    cookies: {
      ...cookieMethods,
      // @supabase/ssr scrive sempre la sua durata (400 giorni) e ignora cookieOptions.maxAge: la limitiamo qui
      // (maxAge 0 = cancellazione, resta com'è).
      setAll: setAll && (((list, headers) => setAll(list.map((c) => ({ ...c, options: { ...c.options, maxAge: Math.min(c.options?.maxAge ?? MAX_AGE, MAX_AGE) } })), headers)) as SetAllCookies),
    },
    cookieOptions: { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/" },
    global: { headers: ip ? { "Sb-Forwarded-For": ip } : {} },
  });
}
