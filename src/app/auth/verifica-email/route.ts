import { NextResponse, type NextRequest } from "next/server";

/**
 * Vecchio indirizzo del link di conferma: rimanda alla pagina col pulsante (/accedi/conferma-email), dove la conferma
 * parte al clic. Aprire il link da solo non consuma più niente (gli antivirus delle caselle lo fanno in automatico).
 */
export function GET(request: NextRequest) {
  return NextResponse.redirect(new URL(`/accedi/conferma-email${request.nextUrl.search}`, request.url), 303);
}
