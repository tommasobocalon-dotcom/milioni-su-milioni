import { describe, expect, it } from "vitest";
import { isImpossiblePath } from "./probe-path";

/** Indirizzi che nessuna pagina del sito può avere: 404 subito nel proxy, non la pagina "non c'è" con codice 200. */
describe("isImpossiblePath", () => {
  it("riconosce i percorsi che provano gli scanner", () => {
    for (const p of ["/.git/HEAD", "/.svn/entries", "/CVS/Root", "/_vti_bin/shtml.dll", "/forums/config.php", "/~root/x", "/inc/dbase.php", "/accedi/azienda~", "/idraulico/padova~"]) {
      expect(isImpossiblePath(p), p).toBe(true);
    }
  });

  it("lascia passare le pagine vere e i file a un livello", () => {
    for (const p of [
      "/",
      "/robots.txt",
      "/sitemap.xml",
      "/idraulico/padova",
      "/area-partner/lead/0b6f1c1e-7c1b-4a7e-9a55-6b0d0b0b0b0b",
      "/auth/google/callback",
      "/richiesta/com-e-andata/a1a1",
      "/admin/partner/0b6f1c1e-7c1b-4a7e-9a55-6b0d0b0b0b0b/vista",
      "/.well-known/security.txt",
      "/gestionale/manifest.webmanifest",
      "/esempi/lavori/bagno-1.jpg",
    ]) {
      expect(isImpossiblePath(p), p).toBe(false);
    }
  });
});
