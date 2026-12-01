import { eq, sql } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { consumeAuthToken, passwordSetupPath } from "@/lib/auth/email-links";
import { getSessionUser, landingPathFor } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { auditLogs, sessions, users } from "@/lib/db/schema";

/**
 * Link di conferma dell'email (vale 24 ore, una volta sola).
 *
 * Chi registra un account con l'email di un altro sceglie anche la password: se il vero proprietario apre il link,
 * l'account diventerebbe confermato con la password (e le sessioni) di chi l'ha preparato. Quindi, alla prima
 * conferma aperta in un browser che non è dentro quell'account, password e sessioni si annullano e la password la
 * sceglie chi ha davvero la casella. Chi conferma dallo stesso browser con cui si è registrato non vede differenze.
 */
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") ?? "";
  const confirmed = await db.transaction(async (tx) => {
    const userId = await consumeAuthToken(tx, token, "email_verify");
    if (!userId) return null;
    const [before] = await tx.select({ verifiedAt: users.emailVerifiedAt, passwordHash: users.passwordHash }).from(users).where(eq(users.id, userId));
    await tx.update(users).set({ emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, now())` }).where(eq(users.id, userId));
    await tx.insert(auditLogs).values({ actor: userId, action: "auth.email_verified", entity: "user", entityId: userId });
    return { userId, firstTime: !before?.verifiedAt, hasPassword: !!before?.passwordHash };
  });
  // Chi è già dentro torna nella sua area (l'avviso "conferma la tua email" sparisce o resta col tasto per rimandarlo).
  const client = await getSessionUser("client");
  const business = client ? null : await getSessionUser("business");

  if (confirmed?.firstTime && confirmed.hasPassword && client?.id !== confirmed.userId && business?.id !== confirmed.userId) {
    await db.transaction(async (tx) => {
      await tx.update(users).set({ passwordHash: null }).where(eq(users.id, confirmed.userId));
      await tx.delete(sessions).where(eq(sessions.userId, confirmed.userId));
      await tx.insert(auditLogs).values({ actor: confirmed.userId, action: "auth.password_cleared_on_verify", entity: "user", entityId: confirmed.userId });
    });
    const setup = await passwordSetupPath(confirmed.userId);
    return NextResponse.redirect(new URL(setup ?? "/accedi/password", request.url), 303);
  }

  const target = client
    ? await landingPathFor(client.id, "client")
    : business
      ? await landingPathFor(business.id, "business")
      : `/accedi?avviso=${confirmed ? "email-confermata" : "link-scaduto"}`;
  return NextResponse.redirect(new URL(target, request.url), 303);
}
