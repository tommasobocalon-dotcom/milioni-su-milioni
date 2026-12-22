import { describe, expect, it } from "vitest";
import { isSameOrigin, sameOrigin } from "./same-origin";

/** Route POST che usano i cookie (vista del team): solo da pagine dello stesso indirizzo. */
describe("isSameOrigin", () => {
  it("accetta la stessa origine, anche con la porta", () => {
    expect(isSameOrigin("https://admin.gecoitalia.it", "admin.gecoitalia.it")).toBe(true);
    expect(isSameOrigin("http://localhost:3000", "localhost:3000")).toBe(true);
  });

  it("rifiuta un altro sottodominio o un altro sito", () => {
    expect(isSameOrigin("https://gecoitalia.it", "admin.gecoitalia.it")).toBe(false);
    expect(isSameOrigin("https://evil.example", "admin.gecoitalia.it")).toBe(false);
    expect(isSameOrigin("null", "admin.gecoitalia.it")).toBe(false);
  });

  it("senza Origin lascia passare: i browser la mandano sempre nei POST, chi non la manda non ha i cookie della vittima", () => {
    expect(isSameOrigin(null, "admin.gecoitalia.it")).toBe(true);
  });
});

describe("sameOrigin con Origin: null (pagina no-referrer, es. dopo la conferma dell'email)", () => {
  const request = (site?: string) => ({
    headers: new Headers({ origin: "null", host: "gecoitalia.it", ...(site ? { "sec-fetch-site": site } : {}) }),
    nextUrl: { host: "gecoitalia.it" },
  });

  it("accetta solo se il browser dice che la pagina è dello stesso indirizzo", () => {
    expect(sameOrigin(request("same-origin"))).toBe(true);
    expect(sameOrigin(request("same-site"))).toBe(false);
    expect(sameOrigin(request("cross-site"))).toBe(false);
    expect(sameOrigin(request())).toBe(false);
  });
});
