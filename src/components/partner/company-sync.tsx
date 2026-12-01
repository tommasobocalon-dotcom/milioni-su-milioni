"use client";

import { useEffect } from "react";

/**
 * Con più aziende la scelta sta in un cookie: dopo aver scelto B in una scheda, le altre schede ancora aperte su A
 * agirebbero su B. Ogni pagina dell'Area Partner annuncia la sua azienda alle altre schede; chi mostra un'azienda
 * diversa si ricarica. Il server controlla comunque profilo e disdetta (actions.ts, OTHER_TAB).
 */
export function CompanySync({ partnerId }: { partnerId: string }) {
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel("geco-azienda");
    channel.onmessage = (e) => {
      if (e.data !== partnerId) location.reload();
    };
    channel.postMessage(partnerId);
    return () => channel.close();
  }, [partnerId]);
  return null;
}
