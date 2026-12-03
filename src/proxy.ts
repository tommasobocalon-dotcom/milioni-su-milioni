import { NextResponse, type NextRequest } from "next/server";
import { routeByHost } from "@/lib/domain/admin-host";
import { isImpossiblePath } from "@/lib/domain/probe-path";
import { VISITOR_COOKIE } from "@/lib/domain/ranking";
import { hasSiteAccess, parseSiteAccess } from "@/lib/domain/site-access";
import { forwardedIp, supabaseWithCookies } from "@/lib/supabase/ssr";

const WEBHOOKS = new Set(["/api/stripe/webhook", "/api/assistenza/email", "/api/cron/esito-richieste"]);

/**
 * Sito di prova visibile solo al team: con SITE_ACCESS impostata ogni richiesta chiede nome e password.
 * Con ADMIN_URL il gestionale vive solo sul suo indirizzo (es. admin.gecoitalia.it) e sparisce dal sito.
 */
export async function proxy(request: NextRequest) {
  // Stripe, il provider email e il cron di Vercel non conoscono le credenziali del team: hanno firma o token propri (route.ts).
  if (WEBHOOKS.has(request.nextUrl.pathname)) return NextResponse.next();
  // Indirizzi che nessuna pagina può avere (/.git/HEAD, /CVS/Root…): 404 vero, prima dello streaming che parte col 200.
  // Risposta semplice e non una riscrittura: su Vercel la pagina riscritta ripassa dal proxy e prenderebbe il 401 del sito di prova.
  if (isImpossiblePath(request.nextUrl.pathname)) return new NextResponse("Pagina non trovata.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  const logins = parseSiteAccess(process.env.SITE_ACCESS);
  if (logins && !hasSiteAccess(request.headers.get("authorization"), logins)) {
    return new NextResponse("Sito di prova riservato al team.", {
      status: 401,
      headers: { "WWW-Authenticate": 'Basic realm="geco - sito di prova", charset="UTF-8"' },
    });
  }

  const route = routeByHost({
    // L'host vero della richiesta: nextUrl in sviluppo riporta quello del server, non quello chiesto dal browser.
    host: request.headers.get("host") ?? request.nextUrl.host,
    pathname: request.nextUrl.pathname,
    search: request.nextUrl.search,
    adminUrl: process.env.ADMIN_URL,
    siteUrl: process.env.APP_URL,
  });
  if (route.action === "redirect") return NextResponse.redirect(route.location);
  // Un percorso che non esiste: risponde la pagina 404 del sito.
  if (route.action === "not-found") return NextResponse.rewrite(new URL("/_non-esiste", request.url));

  // Id casuale della visita: ogni visitatore vede le aziende di pari grado in un ordine suo (ranking.ts).
  // Cookie di sessione tecnico: scade alla chiusura del browser, non identifica la persona.
  const visitor = request.cookies.has(VISITOR_COOKIE) ? null : crypto.randomUUID();
  if (visitor) request.cookies.set(VISITOR_COOKIE, visitor);
  let response = NextResponse.next({ request });

  // Sessione di Supabase Auth: il token dura un'ora e le pagine non possono riscrivere i cookie, quindi il rinnovo
  // si fa qui, prima che le pagine leggano la sessione (getClaims verifica la firma e, se serve, rinnova).
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && request.cookies.getAll().some((c) => c.name.startsWith("sb-"))) {
    const supabase = supabaseWithCookies(
      {
        getAll: () => request.cookies.getAll(),
        setAll: (list, headers) => {
          for (const { name, value } of list) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of list) response.cookies.set(name, value, options);
          for (const [key, value] of Object.entries(headers ?? {})) response.headers.set(key, value);
        },
      },
      forwardedIp(request.headers),
    );
    await supabase.auth.getClaims();
  }

  if (visitor) response.cookies.set(VISITOR_COOKIE, visitor, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
  return response;
}

// Solo pagine e API: JS, CSS, immagini, video e font arrivano direttamente dalla CDN, senza passare di qui.
export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\.(?:mp4|webm|jpg|jpeg|png|webp|avif|gif|svg|ico|woff2?)$).*)"],
};
