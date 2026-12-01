import { timingSafeEqual } from "node:crypto";
import { connection, NextResponse, type NextRequest } from "next/server";
import { sendFollowUps } from "@/lib/data/lead-follow-up";
import { applyRetention } from "@/lib/data/retention";

/**
 * Cron giornaliero di Vercel (vercel.json): email "Com'è andata?" ai clienti 3 giorni dopo la consegna della richiesta,
 * poi la cancellazione dei dati scaduti secondo l'informativa privacy (applyRetention). Un solo cron per entrambe.
 * Con CRON_SECRET impostata (Vercel la manda come "Authorization: Bearer …") accetta solo il cron. Senza, chiunque può
 * chiamarla ma non cambia nulla di più: ogni richiesta riceve l'email una volta sola (follow_up_sent_at).
 */
export async function GET(request: NextRequest) {
  // Senza, con Cache Components la build eseguirebbe la route in anticipo (email mandate durante il deploy) e il cron
  // riceverebbe poi una risposta fissa.
  await connection();
  const secret = process.env.CRON_SECRET;
  // Su Vercel (VERCEL=1) il segreto è obbligatorio: senza, chiunque potrebbe far partire le email. In locale e nei test no.
  if (!secret && process.env.VERCEL) return NextResponse.json({ error: "CRON_SECRET non impostata" }, { status: 503 });
  if (secret) {
    const given = Buffer.from(request.headers.get("authorization") ?? "");
    const expected = Buffer.from(`Bearer ${secret}`);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
      return NextResponse.json({ error: "Non autorizzato" }, { status: 401 });
    }
  }
  const sent = await sendFollowUps();
  return NextResponse.json({ sent, retention: await applyRetention() });
}
