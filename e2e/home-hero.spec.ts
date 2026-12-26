import { expect, test } from "@playwright/test";

/** Hero della Home (26/12/2026): navbar trasparente sopra i video, voci dirette, ricerca in fondo. */

test("le voci sopra la hero portano alle pagine giuste e la navbar diventa bianca", async ({ page }) => {
  const header = page.locator("header").first();
  const links: [string, RegExp][] = [
    ["Trova casa", /\/trova-casa$/],
    ["Trova un professionista", /\/trova-professionista$/],
    ["Chi siamo", /\/chi-siamo$/],
    ["Area clienti", /\/accedi$/],
    ["Area aziende", /\/accedi\/azienda$/],
  ];
  await page.goto("/");
  for (const [name, url] of links) {
    await expect(header).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await header.getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(url);
    // Next tiene la Home nascosta nel DOM: la navbar non deve restare trasparente (scritte bianche su bianco).
    if (!url.source.includes("accedi")) await expect(header).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await page.goBack();
    await expect(page.getByRole("heading", { level: 1, name: /Per ogni immobile/ })).toBeVisible();
  }

  // Appena si scorre la navbar diventa bianca, con le stesse voci.
  await page.mouse.wheel(0, 300);
  await expect(header).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(header.getByRole("link", { name: "Trova casa" })).toBeVisible();
  await header.getByRole("button", { name: "Esplora" }).click();
  await header.getByRole("link", { name: /^Ispirazione/ }).click();
  await expect(page).toHaveURL(/\/ispirazione$/);
});

test("la ricerca della hero avvisa se è vuota e porta ai risultati", async ({ page }) => {
  await page.goto("/");
  const search = page.getByRole("search", { name: "Cerca un professionista o un'agenzia" });
  await search.getByRole("button", { name: "Cerca" }).click();
  await expect(search.getByText("Campo obbligatorio")).toBeVisible();
  await search.getByLabel("Di cosa hai bisogno?").fill("rifare il bagno");
  await expect(search.getByText("Campo obbligatorio")).toHaveCount(0);
  await search.getByLabel("In quale comune?").fill("Treviso");
  await search.getByRole("button", { name: "Cerca" }).click();
  await expect(page).toHaveURL(/\/trova-professionista\?.*dove=Treviso/i);
});

test("la hero suggerisce solo i comuni delle province aperte, Cerca la tua città tutto il Veneto", async ({ page }) => {
  await page.goto("/");
  const options = (id: string) => page.locator(`datalist#${id} option`).evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value));
  const hero = await options("comuni-veneto");
  expect(hero).toContain("Treviso (TV)");
  expect(hero.filter((v) => v.endsWith("(BL)"))).toEqual([]);
  await expect(page.locator("datalist#comuni-tutti")).toBeAttached();
  expect(await options("comuni-tutti")).toEqual(expect.arrayContaining(["Belluno (BL)", "Mestre (VE)"]));
});

test("il pulsante pausa ferma e fa ripartire il video", async ({ page }) => {
  await page.goto("/");
  const playing = () => page.locator("[data-hero] video").evaluateAll((v) => v.some((x) => !(x as HTMLVideoElement).paused));
  await expect.poll(playing).toBe(true);
  await page.getByRole("button", { name: "Ferma il video" }).click();
  await expect.poll(playing).toBe(false);
  await page.getByRole("button", { name: "Riproduci il video" }).click();
  await expect.poll(playing).toBe(true);
});

test("da telefono la hero sta nello schermo e il menu si apre", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("search", { name: "Cerca un professionista o un'agenzia" }).getByRole("button", { name: "Cerca" })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.locator("header summary").click();
  await page.locator("header").getByRole("link", { name: "Trova un'agenzia" }).click();
  await expect(page).toHaveURL(/\/trova-casa$/);
});
