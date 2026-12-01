import { NextResponse, type NextRequest } from "next/server";
import { recordBrowserEvent, visitorSalt } from "@/lib/data/stats";
import { clientIp } from "@/lib/security/ip-limit";
import { parseTrackEvent, visitorKey } from "@/lib/domain/track-event";

/**
 * Visite del profilo e aperture del modulo di contatto, mandate dal browser (TrackEvent) dopo il caricamento.
 * Così le pagine dei profili restano statiche e veloci invece di ricostruirsi a ogni visita per scrivere la riga.
 * Una sola per visitatore, azienda e giorno (recordBrowserEvent): ricaricare la pagina o chiamare l'indirizzo a mano
 * non gonfia le statistiche. Risponde sempre 204: un id che non esiste fa fallire il vincolo sul partner e non scrive nulla.
 */
export async function POST(request: NextRequest) {
  const event = parseTrackEvent(await request.json().catch(() => null));
  if (event) {
    // Chiave: il sale casuale di oggi, cancellato domani (visitorSalt): l'impronta non si può più ricalcolare.
    const now = new Date();
    const visitor = visitorKey(await clientIp(), now, await visitorSalt(now));
    await recordBrowserEvent(event.partnerId, event.type, visitor).catch(() => {});
  }
  return new NextResponse(null, { status: 204 });
}
