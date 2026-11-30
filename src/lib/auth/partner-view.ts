import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { partnerViews } from "@/lib/db/schema";

/**
 * "Vedi come l'azienda" (PRD §10, impersonificazione in sola lettura). Il gestionale vive su un altro indirizzo
 * (ADMIN_URL), quindi il suo cookie non arriva al sito: il gestionale crea un link usa e getta, il sito lo scambia
 * con un codice nuovo da tenere nel cookie. Così un link finito nella cronologia o in un log non apre niente.
 */

export const PARTNER_VIEW_COOKIE = "geco_vista";
/** Una vista dura al massimo un'ora dalla creazione del link. */
export const PARTNER_VIEW_TTL_MS = 60 * 60_000;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const newToken = () => randomBytes(32).toString("base64url");

/** Dal gestionale: link da aprire sul sito. */
export async function createPartnerView(adminId: string, partnerId: string, now = new Date()): Promise<string> {
  const token = newToken();
  await db.insert(partnerViews).values({ id: hash(token), partnerId, adminId, expiresAt: new Date(now.getTime() + PARTNER_VIEW_TTL_MS) });
  return token;
}

/** Sul sito: scambia il link (una volta sola) con il codice del cookie. Null se già usato o scaduto. */
export async function openPartnerView(linkToken: string, now = new Date()): Promise<string | null> {
  const cookie = newToken();
  const [row] = await db
    .update(partnerViews)
    .set({ id: hash(cookie), openedAt: now })
    .where(and(eq(partnerViews.id, hash(linkToken)), isNull(partnerViews.openedAt), gt(partnerViews.expiresAt, now)))
    .returning({ id: partnerViews.id });
  return row ? cookie : null;
}

export type PartnerView = { partnerId: string; adminId: string; expiresAt: Date };

/** La vista aperta con questo cookie, se non è scaduta. */
export async function findPartnerView(cookieToken: string, now = new Date()): Promise<PartnerView | null> {
  const [row] = await db
    .select({ partnerId: partnerViews.partnerId, adminId: partnerViews.adminId, expiresAt: partnerViews.expiresAt })
    .from(partnerViews)
    .where(and(eq(partnerViews.id, hash(cookieToken)), isNotNull(partnerViews.openedAt), gt(partnerViews.expiresAt, now)))
    .limit(1);
  return row ?? null;
}

export async function closePartnerView(cookieToken: string) {
  await db.delete(partnerViews).where(eq(partnerViews.id, hash(cookieToken)));
}
