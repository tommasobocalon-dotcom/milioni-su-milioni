"use server";

import { redirect } from "next/navigation";
import { answerFollowUp, optOutFollowUps } from "@/lib/data/lead-follow-up";

/** Risposta del cliente all'email "Com'è andata?": vale il codice segreto del link, non l'id della richiesta. */
export async function answer(token: string, contacted: boolean) {
  const ok = await answerFollowUp(token, contacted);
  redirect(ok ? `/richiesta/com-e-andata/${token}` : "/");
}

/** "Non voglio più ricevere email come questa": pulsante (non link) perché i filtri antispam aprono da soli i link. */
export async function stopFollowUps(token: string) {
  const ok = await optOutFollowUps(token);
  redirect(ok ? `/richiesta/com-e-andata/${token}#non-scrivermi` : "/");
}
