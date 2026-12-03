import { describe, expect, it } from "vitest";
import { renderEmail } from "./email-layout";

const appUrl = "https://gecoitalia.it";

describe("renderEmail", () => {
  it("trasforma i link del sito in pulsanti e aggiunge logo, assistenza e privacy", () => {
    const { html, text } = renderEmail({
      subject: "Conferma",
      appUrl,
      text: "Ciao Anna,\n\nconferma il tuo indirizzo:\n\nhttps://gecoitalia.it/accedi/conferma-email?token=abc123456789",
    });
    expect(html).toContain(`src="${appUrl}/email/logo.png"`);
    expect(html).toContain(">Conferma la tua email</a>");
    expect(html).toContain('href="https://gecoitalia.it/accedi/conferma-email?token=abc123456789"');
    expect(html).not.toContain("<strong style=\"font-size:22px"); // le cifre del token non sono un codice
    expect(html).toContain(`${appUrl}/privacy`);
    expect(html).toContain("mailto:info@gecoitalia.it");
    expect(text).toContain("Informativa privacy: https://gecoitalia.it/privacy");
    expect(text).toContain("Assistenza: info@gecoitalia.it");
  });

  it("toglie l'HTML scritto dagli utenti e mette in evidenza il codice", () => {
    const { html } = renderEmail({ subject: "x", appUrl, text: 'Messaggio di <script>alert(1)</script> "Mario": il codice è 482913.' });
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toMatch(/<strong[^>]*>482913<\/strong>/);
  });

  it("lascia come link semplici gli indirizzi esterni", () => {
    const { html } = renderEmail({ subject: "x", appUrl, text: "Guida: https://example.com/guida." });
    expect(html).toContain('<a href="https://example.com/guida"');
    expect(html).not.toContain("padding:13px 22px");
  });
});
