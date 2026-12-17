import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

// Content-Security-Policy: in sviluppo servono eval e websocket per l'hot reload di Next/React.
const isDev = process.env.NODE_ENV !== "production";
// Indirizzi da cui Google Ads (gtag) e Meta caricano script, mandano le conversioni (anche come immagini 1×1) e aprono
// iframe di misurazione. Elenco di Google: developers.google.com/tag-platform/security/guides/csp, con il dominio del
// paese (google.it) scritto per esteso perché la CSP non ammette google.*.
const ADS_HOSTS = {
  script:
    "https://www.googletagmanager.com https://www.googleadservices.com https://www.google.com https://googleads.g.doubleclick.net https://connect.facebook.net",
  connect:
    "https://www.googletagmanager.com https://www.google.com https://www.google.it https://www.googleadservices.com https://googleads.g.doubleclick.net https://ad.doubleclick.net https://pagead2.googlesyndication.com https://*.google-analytics.com https://*.analytics.google.com https://www.facebook.com https://connect.facebook.net",
  img: "https://www.googletagmanager.com https://www.googleadservices.com https://googleads.g.doubleclick.net https://pagead2.googlesyndication.com https://www.google.com https://www.google.it https://www.facebook.com",
  frame: "https://td.doubleclick.net https://www.googletagmanager.com https://www.facebook.com",
};
// Banner dei cookie di iubenda (components/site/consent.tsx): script e stili dal CDN, scelte salvate sui loro server,
// cookie policy aperta in una finestra sopra la pagina.
const IUBENDA_HOSTS = {
  script: "https://cdn.iubenda.com https://cs.iubenda.com",
  style: "https://cdn.iubenda.com",
  connect: "https://*.iubenda.com",
  img: "https://cdn.iubenda.com",
  frame: "https://www.iubenda.com",
};
// Foto caricate dalle aziende: Supabase Storage in produzione (SUPABASE_URL), su disco in sviluppo (/uploads).
const SUPABASE_HOST = process.env.SUPABASE_URL ? new URL(process.env.SUPABASE_URL).hostname : "*.supabase.co";
const csp = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  // Tutte le foto passano da next/image (/_next/image, quindi 'self'), anche quelle su Supabase; blob: per l'anteprima
  // delle foto scelte nei moduli. Fuori da qui solo i pixel delle pubblicità, caricati dopo "Accetta" nel banner.
  `img-src 'self' data: blob: ${ADS_HOSTS.img} ${IUBENDA_HOSTS.img}`,
  // Video della Home in public/hero.
  "media-src 'self'",
  "font-src 'self' data:",
  // Tailwind e Next iniettano stili inline: senza nonce 'unsafe-inline' evita di rompere la UI.
  `style-src 'self' 'unsafe-inline' ${IUBENDA_HOSTS.style}`,
  // Cloudflare Turnstile (antispam): script e iframe del widget, verifica dal browser.
  // Google Ads e pixel di Meta: caricati solo dopo "Accetta" nel banner dei cookie (components/site/consent.tsx).
  `script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com ${ADS_HOSTS.script} ${IUBENDA_HOSTS.script}${isDev ? " 'unsafe-eval'" : ""}`,
  `frame-src https://challenges.cloudflare.com https://www.youtube-nocookie.com https://player.vimeo.com ${ADS_HOSTS.frame} ${IUBENDA_HOSTS.frame}`,
  // MapLibre gira in un web worker creato da un blob.
  "worker-src 'self' blob:",
  // Turnstile + tile di OpenStreetMap (mappa dei risultati).
  // Sentry (regione UE): errori del browser.
  `connect-src 'self' https://challenges.cloudflare.com https://tile.openstreetmap.org https://*.ingest.de.sentry.io ${ADS_HOSTS.connect} ${IUBENDA_HOSTS.connect}${isDev ? " ws:" : ""}`,
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // HSTS: i browser lo applicano solo su HTTPS (ignorato su localhost http).
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const nextConfig: NextConfig = {
  // Cartella propria per il server dei test end-to-end, così gira accanto a `npm run dev` (playwright.config.ts).
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  // Per provare in locale sito e gestionale su due indirizzi (src/proxy.ts) servono due nomi diversi da
  // "localhost": APP_URL=http://sito.localhost:3000 e ADMIN_URL=http://admin.localhost:3000.
  allowedDevOrigins: ["sito.localhost", "admin.localhost"],
  cacheComponents: true,
  // Partial Prefetching spento (17/12/2026): dopo un updateTag("catalog") il prefetch della Home dalle altre pagine
  // faceva rigenerare "/" su Vercel e la cache di getOpenProvinceCodes restava in attesa 54 s, poi "Qualcosa non ha
  // funzionato" a chi era sul sito (Sentry GECO-8 / GECO-7, visto nei log di Vercel). Nessuna pagina ne dipende.
  partialPrefetching: false,
  // Foto profilo fino a 2 MB più il margine del multipart.
  // 8 foto di un progetto, ridotte nel browser (PortfolioForm): stanno sotto il limite di 4,5 MB delle richieste su Vercel.
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  poweredByHeader: false,
  // next/image scarica le foto da Supabase e le serve dal sito: solo dal bucket pubblico, senza query, così
  // l'ottimizzatore di immagini non fa da proxy verso altri indirizzi.
  images: {
    remotePatterns: [{ protocol: "https", hostname: SUPABASE_HOST, port: "", pathname: "/storage/v1/object/public/**", search: "" }],
  },
  // La pagina dei pacchetti si chiamava "token" finché si pagava a crediti (tolti l'11/11/2026).
  async redirects() {
    return [{ source: "/area-partner/token", destination: "/area-partner/sponsorizzazioni", permanent: true }];
  },
  // File statici (immagini, video, font) che non esistono in public/: 404 vero invece di finire nelle pagine dinamiche.
  // `afterFiles` arriva dopo i file reali, quindi quelli esistenti si servono come prima.
  async rewrites() {
    return {
      beforeFiles: [],
      afterFiles: [{ source: "/:dir+/:file(.+\\.(?:png|jpe?g|gif|webp|avif|svg|ico|mp4|webm|woff2?))", destination: "/file-non-trovato" }],
      fallback: [],
    };
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Video e poster della hero restano nel browser per un anno: per cambiarli si usa un nome di file nuovo.
      { source: "/hero/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    ];
  },
};

// Sentry: con SENTRY_AUTH_TOKEN (e SENTRY_ORG, SENTRY_PROJECT) la build carica le source map, così gli errori del
// browser mostrano il codice vero e non quello compresso. Senza, la build resta uguale e gli errori arrivano lo stesso.
export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN, deleteSourcemapsAfterUpload: true },
  silent: !process.env.CI,
  telemetry: false,
});
