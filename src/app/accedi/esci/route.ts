import { NextResponse, type NextRequest } from "next/server";
import { destroySession } from "@/lib/auth/session";
import { sameOrigin } from "@/lib/domain/same-origin";

/**
 * "Esci" dall'Area cliente o, con ?area=azienda, dall'area aziende. Route e non Server Action: serve una ricarica
 * completa. Con Cache Components Next tiene in memoria le pagine già viste, compreso il rinvio di /accedi/azienda per
 * chi è già dentro: uscendo senza ricaricare, "Area aziende" riportava ancora alla registrazione (22/12/2026).
 */
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return new NextResponse(null, { status: 403 });
  const business = request.nextUrl.searchParams.get("area") === "azienda";
  await destroySession(business ? "business" : "client");
  return NextResponse.redirect(new URL(business ? "/accedi/azienda" : "/accedi", request.url), 303);
}
