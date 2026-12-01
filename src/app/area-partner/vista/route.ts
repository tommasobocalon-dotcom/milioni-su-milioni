import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { closePartnerView, findPartnerView, openPartnerView, PARTNER_VIEW_COOKIE, PARTNER_VIEW_COOKIE_GRACE_MS } from "@/lib/auth/partner-view";
import { sameOrigin } from "@/lib/domain/same-origin";
import { adminBaseUrl } from "@/lib/domain/admin-host";

/**
 * "Vedi come l'azienda": il gestionale manda qui con il link usa e getta (?t=). Il link diventa un cookie nuovo,
 * valido fino alla scadenza della vista, e si apre l'Area Partner in sola lettura (requirePartner).
 */
export async function GET(request: NextRequest) {
  // Vista scaduta o non più valida (requirePartner): si chiude come con "Esci dalla vista". Una vista ancora valida
  // non si chiude da un link (un sito esterno potrebbe farlo): per quella c'è il pulsante, in POST.
  if (request.nextUrl.searchParams.has("fine")) {
    const token = (await cookies()).get(PARTNER_VIEW_COOKIE)?.value;
    if (token && (await findPartnerView(token))) return NextResponse.redirect(new URL("/area-partner", request.url), 303);
    return endView(request);
  }
  const cookie = await openPartnerView(request.nextUrl.searchParams.get("t") ?? "");
  const view = cookie ? await findPartnerView(cookie) : null;
  if (!cookie || !view) {
    return new NextResponse("Link scaduto o già usato: riapri la vista dal gestionale.", { status: 410, headers: { "content-type": "text/plain; charset=utf-8" } });
  }
  (await cookies()).set(PARTNER_VIEW_COOKIE, cookie, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: new Date(view.expiresAt.getTime() + PARTNER_VIEW_COOKIE_GRACE_MS),
  });
  return NextResponse.redirect(new URL("/area-partner", request.url), 303);
}

/** "Esci dalla vista": chiude la vista e torna alla scheda dell'azienda nel gestionale. */
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return new NextResponse(null, { status: 403 });
  return endView(request);
}

async function endView(request: NextRequest) {
  const store = await cookies();
  const token = store.get(PARTNER_VIEW_COOKIE)?.value;
  const view = token ? await findPartnerView(token) : null;
  if (token) await closePartnerView(token);
  store.delete(PARTNER_VIEW_COOKIE);
  const admin = adminBaseUrl(process.env.ADMIN_URL, process.env.APP_URL ?? request.url);
  return NextResponse.redirect(view ? `${admin}/partner/${view.partnerId}` : admin, 303);
}
