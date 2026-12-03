/**
 * 404 vero per immagini, video e font che non esistono (rewrite `afterFiles` in next.config.ts). Senza, un indirizzo
 * come /email/x.png finiva nella pagina /[categoria]/[comune], che con Cache Components risponde 200 (soft 404).
 */
export function GET() {
  return new Response("Non trovato", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "x-robots-tag": "noindex" } });
}
