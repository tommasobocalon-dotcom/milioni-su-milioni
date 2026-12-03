/** Email all'azienda per una nuova richiesta: cosa chiede il cliente, senza i suoi contatti (restano nell'Area Partner). */
export function leadDetails(l: { requestType: string; place: string; timing: string; callbackSlot: string }) {
  return [`Richiesta: ${l.requestType}`, `Comune: ${l.place}`, `Quando: ${l.timing}`, `Orario per richiamare: ${l.callbackSlot}`].join("\n");
}

/** Email della scheda più quelle dei titolari, una volta sola per indirizzo. */
export function leadRecipients(listingEmail: string | null, ownerEmails: string[]) {
  return [...new Set([listingEmail, ...ownerEmails].filter((e): e is string => Boolean(e)).map((e) => e.trim().toLowerCase()))];
}
