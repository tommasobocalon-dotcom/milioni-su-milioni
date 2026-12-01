/**
 * Indirizzi che nessuna pagina del sito può avere, controllati nel proxy prima di rispondere. Con Cache Components le
 * pagine partono in streaming col codice 200: un `notFound()` dentro la pagina (es. /[categoria]/[comune] con
 * `/.git/HEAD`) mostra "non c'è" ma con 200, e scanner e Google lo leggono come "soft 404". Qui invece è un 404 vero.
 * Solo da due livelli in su: a un livello ci sono file veri come /robots.txt e /sitemap.xml.
 */
export function isImpossiblePath(pathname: string): boolean {
  if (pathname.startsWith("/.well-known/")) return false;
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length < 2) return false;
  const last = segments.length - 1;
  // Le nostre pagine hanno solo segmenti minuscoli, senza punti né "~" (copie di backup tipo /accedi/azienda~, che
  // wapiti prova) e che non iniziano con "_". Il punto va bene solo
  // nell'ultimo segmento dei file di public/ (es. /gestionale/manifest.webmanifest), non per .php, .dll e simili.
  return segments.some(
    (s, i) => (s.includes(".") && !(i === last && PUBLIC_FILE.test(s))) || s.startsWith("_") || s.includes("~") || s !== s.toLowerCase(),
  );
}

const PUBLIC_FILE = /^[a-z0-9][a-z0-9._-]*\.(?:webmanifest|json|mjs|js|txt|xml|css|ico|jpe?g|png|webp|avif|gif|svg|mp4|webm|woff2?|pdf)$/;
