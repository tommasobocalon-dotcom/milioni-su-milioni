import { eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createPartnerView } from "@/lib/auth/partner-view";
import { requireAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { sameOrigin } from "@/lib/domain/same-origin";
import { auditLogs, partnerMembers } from "@/lib/db/schema";

/**
 * "Vedi come l'azienda" (PRD §10): apre sul sito l'Area Partner dell'azienda in sola lettura per un'ora, con un link
 * usa e getta (src/lib/auth/partner-view.ts). Ogni apertura resta nel registro attività. È una route e non una Server
 * Action: il redirect di un'azione verso lo stesso indirizzo lo segue il server, che consumerebbe il link al posto
 * del browser e il cookie della vista non arriverebbe mai.
 */
export async function POST(request: NextRequest, { params }: RouteContext<"/admin/partner/[id]/vista">) {
  // Solo dal gestionale stesso: un'altra pagina dello stesso dominio (es. il sito) non può aprire viste a nome dell'admin.
  if (!sameOrigin(request)) return new NextResponse(null, { status: 403 });
  const admin = await requireAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return new NextResponse(null, { status: 404 });
  // Solo aziende con un account collegato: la vista è l'Area Partner del titolare.
  const [m] = await db.select({ id: partnerMembers.partnerId }).from(partnerMembers).where(eq(partnerMembers.partnerId, id)).limit(1);
  if (!m) return NextResponse.redirect(new URL(`/admin/partner/${id}`, request.url), 303);
  const token = await createPartnerView(admin.id, id);
  await db.insert(auditLogs).values({ actor: admin.email, action: "partner.view", entity: "partner", entityId: id });
  // Con il gestionale su un indirizzo suo l'Area Partner è sul sito (APP_URL), altrimenti sullo stesso indirizzo.
  const site = process.env.ADMIN_URL && process.env.APP_URL ? process.env.APP_URL : request.url;
  return NextResponse.redirect(new URL(`/area-partner/vista?t=${token}`, site), 303);
}
