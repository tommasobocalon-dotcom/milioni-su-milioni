/**
 * Le route POST che agiscono con i cookie (route handler, non Server Action: quelle Next le controlla già da sé)
 * accettano solo richieste partite da pagine dello stesso indirizzo. SameSite=Lax non basta tra sottodomini dello
 * stesso dominio: per il browser gecoitalia.it e admin.gecoitalia.it sono lo stesso "sito".
 */
export function isSameOrigin(origin: string | null, host: string): boolean {
  if (origin === null) return true;
  try {
    return new URL(origin).host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}

/** Host vero della richiesta, come in src/proxy.ts: in sviluppo nextUrl riporta quello del server. */
export function sameOrigin(request: { headers: Headers; nextUrl: { host: string } }): boolean {
  const origin = request.headers.get("origin");
  // Da una pagina "no-referrer" (conferma email, nuova password) il browser scrive Origin: null anche sul nostro sito, e la
  // regola resta passando alle pagine dopo senza ricarica. Sec-Fetch-Site lo scrive solo il browser: un altro sito non può.
  if (origin === "null") return request.headers.get("sec-fetch-site") === "same-origin";
  return isSameOrigin(origin, request.headers.get("host") ?? request.nextUrl.host);
}
