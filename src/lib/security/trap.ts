import "server-only";
import { db } from "@/lib/db/client";
import { auditLogs } from "@/lib/db/schema";
import { parseEmailList } from "@/lib/domain/support";
import { alertTeam } from "@/lib/notify";
import { clientIp } from "@/lib/security/ip-limit";

/**
 * Account trappola: indirizzi finti (TRAP_EMAILS, mai usati da nessuno del team e non scritti nel codice, che è
 * pubblico) che solo un intruso proverebbe ad usare, a mano o da una copia rubata del database. Non bloccano niente:
 * il resto del flusso va avanti come per un'email qualsiasi, così chi attacca non capisce di essere stato visto.
 * Al team arriva un allarme con IP e punto di ingresso (al massimo uno ogni 10 minuti, alertTeam).
 */
export async function springTrap(email: string, where: "accesso" | "registrazione" | "recupero password"): Promise<void> {
  if (!parseEmailList(process.env.TRAP_EMAILS).includes(email)) return;
  const ip = await clientIp();
  await db.insert(auditLogs).values({ actor: ip, action: "auth.trap", entity: "login", entityId: email, data: { where } });
  await alertTeam(
    "Trappola: tentativo su un account finto",
    `Qualcuno ha provato a usare l'account trappola ${email} (${where}) dall'IP ${ip}.\n\nNessuno del team usa questo indirizzo: è quasi certamente un tentativo di intrusione. Se si ripete, bloccare l'IP nel Firewall di Vercel (DEPLOY.md, "Sicurezza: protezione da flood e DDoS").`,
  );
}
