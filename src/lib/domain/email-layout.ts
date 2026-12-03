import { LEGAL_EMAIL, LEGAL_OWNER } from "@/lib/domain/legal";

/**
 * Veste grafica delle email (3/12/2026): logo in testa, testo, logo tondo (casa e geco, chiesto dal cliente il 3/12/2026) sopra i recapiti, pulsanti per i link del sito, recapiti, privacy e
 * termini in fondo. Chi manda un'email scrive solo testo semplice; qui diventa anche HTML. Il logo è un PNG in
 * `public/email/`: i PNG non passano dalla password del sito di prova (matcher di src/proxy.ts), quindi si vede anche lì.
 */

const BRAND = "#243e36";
const INK = "#1f2a26";
const MUTED = "#5b6660";
const PAGE = "#f8f7f4";
const LINE = "#e4e1da";

/** Etichetta del pulsante secondo la pagina del sito a cui porta il link. */
const BUTTONS: [RegExp, string][] = [
  [/\/accedi\/conferma-email/, "Conferma la tua email"],
  [/\/accedi\/nuova-password/, "Scegli la nuova password"],
  [/\/area-partner\/lead\//, "Apri la richiesta"],
  [/\/area-partner\/abbonamento/, "Scegli un piano"],
  [/\/richiesta\/com-e-andata\/[^#\s]+$/, "Rispondi con un clic"],
  [/\/admin/, "Apri nel gestionale"],
];

const URL_RE = /https?:\/\/[^\s<>"]+[^\s<>".,;:!?)]/g;

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function button(url: string, label: string) {
  const copy = `<p style="margin:0 0 18px;font-size:12px;line-height:1.5;color:${MUTED};word-break:break-all">Se il pulsante non funziona, copia questo indirizzo nel browser: ${escape(url)}</p>`;
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 8px"><tr><td style="border-radius:10px;background:${BRAND}"><a href="${escape(url)}" style="display:inline-block;padding:13px 22px;font-weight:600;font-size:15px;color:#ffffff;text-decoration:none;border-radius:10px">${escape(label)}</a></td></tr></table>${copy}`;
}

/** Un paragrafo: i link del sito con un'etichetta nota diventano pulsanti, gli altri link restano link, i codici di 6 cifre in grande. */
function paragraph(p: string, appUrl: string) {
  const buttons: string[] = [];
  let text = p;
  for (const url of p.match(URL_RE) ?? []) {
    const label = url.startsWith(appUrl) ? BUTTONS.find(([re]) => re.test(url))?.[1] : undefined;
    if (!label) continue;
    // Il link sparisce dal testo (anche i due punti che lo introducevano) e diventa un pulsante sotto.
    text = text.replace(new RegExp(`:?\\s*${url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`), "");
    buttons.push(button(url, label));
  }
  // Link e codici in un solo passaggio, così le cifre dentro un link non diventano un codice.
  let html = escape(text.trim())
    .replace(new RegExp(`(${URL_RE.source})|\\b(\\d{6})\\b`, "g"), (_m, u: string | undefined, code: string | undefined) =>
      u
        ? `<a href="${u}" style="color:${BRAND};font-weight:600">${u.includes("#non-scrivermi") ? "Non scrivermi più" : u}</a>`
        : `<strong style="font-size:22px;letter-spacing:3px;color:${INK}">${code}</strong>`,
    )
    .replace(/\n/g, "<br>");
  if (html) html = `<p style="margin:0 0 14px">${html}</p>`;
  return html + buttons.join("");
}

/** Recapiti in fondo a ogni email, uguali in HTML e in testo. */
function footerLines(appUrl: string) {
  const owner = LEGAL_OWNER ? `${LEGAL_OWNER.name}, ${LEGAL_OWNER.address}, C.F. ${LEGAL_OWNER.taxCode}` : null;
  return { owner, site: appUrl.replace(/^https?:\/\//, ""), assistance: `${appUrl}/assistenza`, privacy: `${appUrl}/privacy`, terms: `${appUrl}/termini` };
}

export function renderEmail({ subject, text, appUrl }: { subject: string; text: string; appUrl: string }): { html: string; text: string } {
  const f = footerLines(appUrl);
  const body = text
    .split(/\n{2,}/)
    .map((p) => paragraph(p, appUrl))
    .join("");
  const link = (href: string, label: string) => `<a href="${escape(href)}" style="color:${MUTED};text-decoration:underline">${escape(label)}</a>`;
  const html = `<!doctype html>
<html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escape(subject)}</title></head>
<body style="margin:0;padding:0;background:${PAGE}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAGE}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid ${LINE};border-radius:16px;overflow:hidden;font-family:Inter,Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:${INK}">
<tr><td style="background:${BRAND};padding:20px 28px"><a href="${escape(appUrl)}"><img src="${escape(appUrl)}/email/logo.png" width="180" height="30" alt="GecoItalia" style="display:block;border:0"></a></td></tr>
<tr><td style="padding:28px 28px 14px">${body}</td></tr>
<tr><td style="padding:18px 28px 24px;border-top:1px solid ${LINE};font-size:12.5px;line-height:1.6;color:${MUTED}">
<img src="${escape(appUrl)}/email/logo-tondo.png" width="64" height="64" alt="" style="display:block;border:0;margin:0 0 12px">
<p style="margin:0 0 6px"><strong style="color:${INK}">GecoItalia</strong> · Agenzie immobiliari, tecnici e artigiani del Veneto · ${link(appUrl, f.site)}</p>
<p style="margin:0 0 6px">Assistenza: ${link(`mailto:${LEGAL_EMAIL}`, LEGAL_EMAIL)} · ${link(f.assistance, "Centro assistenza")}</p>
<p style="margin:0 0 6px">${link(f.privacy, "Informativa privacy")} · ${link(f.terms, "Termini e condizioni")}</p>
${f.owner ? `<p style="margin:0 0 6px">Titolare del trattamento: ${escape(f.owner)}</p>` : ""}<p style="margin:0">Hai ricevuto questa email per il tuo account o per una richiesta fatta su GecoItalia.</p>
</td></tr>
</table></td></tr></table>
</body></html>`;
  const plain = [
    text,
    "—",
    `GecoItalia · ${f.site}`,
    `Assistenza: ${LEGAL_EMAIL} · ${f.assistance}`,
    `Informativa privacy: ${f.privacy}`,
    ...(f.owner ? [`Titolare del trattamento: ${f.owner}`] : []),
  ].join("\n");
  return { html, text: plain };
}
