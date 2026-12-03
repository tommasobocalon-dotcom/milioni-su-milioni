import { expect, test } from "@playwright/test";
import { ownIp } from "./client-ip";
import { setProvinceOpen } from "./province";

/**
 * Pagine "categoria × comune" per i motori di ricerca (PRD §15): /idraulico/padova mostra gli idraulici che lavorano
 * a Padova, con titolo e indirizzo canonico propri. Esistono solo dove c'è almeno un'azienda, nelle province attive
 * (gestionale → Zone; al lancio solo Treviso, qui si apre Padova dove stanno le aziende di esempio) e sono nella sitemap.
 */

test.use(ownIp());

test.describe.configure({ mode: "serial" });
test.beforeAll(async ({ browser }) => setProvinceOpen(browser, "Padova", true));
test.afterAll(async ({ browser }) => setProvinceOpen(browser, "Padova", false));

test("/idraulico/padova elenca gli idraulici di Padova con titolo e indirizzo canonico", async ({ page }) => {
  await page.goto("/idraulico/padova");
  await expect(page.getByRole("heading", { level: 1, name: "Idraulici a Padova" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Rossi Impianti" }).first()).toBeVisible();
  await expect(page).toHaveTitle(/^Idraulici a Padova · GecoItalia$/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/idraulico\/padova$/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /Padova/);
});

test("le agenzie hanno la loro pagina per comune", async ({ page }) => {
  await page.goto("/agenzia-immobiliare/padova");
  await expect(page.getByRole("heading", { level: 1, name: "Agenzie immobiliari a Padova" })).toBeVisible();
});

test("categoria o comune inesistenti, o nessuna azienda in zona, danno la pagina 404", async ({ page }) => {
  for (const path of ["/idraulico/comune-che-non-esiste", "/mestiere-inventato/padova", "/giardiniere/padova", "/idraulico/pad"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).not.toContainText(/ a /);
    await expect(page.locator('head meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  }
});

test("la sitemap contiene le pagine con aziende e non quelle vuote", async ({ request }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  expect(xml).toMatch(/\/idraulico\/padova<\/loc>/);
  expect(xml).not.toMatch(/\/giardiniere\//);
});

test("le pagine si collegano tra loro e dalle schede delle aziende", async ({ page }) => {
  await page.goto("/idraulico/padova");
  const nearby = page.getByRole("region", { name: "Idraulici nei comuni vicini" });
  await expect(nearby.getByRole("link").first()).toBeVisible();
  await page.getByRole("region", { name: "Altri servizi a Padova" }).getByRole("link", { name: "Agenzie immobiliari" }).click();
  await expect(page).toHaveURL(/\/agenzia-immobiliare\/padova$/);

  await page.goto("/professionisti/padova/idraulico/rossi-impianti");
  await page.getByRole("link", { name: "Cerca idraulici a Padova" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Idraulici a Padova" })).toBeVisible();
});

test("in una provincia chiusa le pagine danno 404 ed escono dalla sitemap", async ({ page, request, browser }) => {
  await setProvinceOpen(browser, "Padova", false);
  await page.goto("/idraulico/padova");
  await expect(page.getByRole("heading", { level: 1 })).not.toContainText(/ a /);
  await expect(page.locator('head meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  expect(await (await request.get("/sitemap.xml")).text()).not.toMatch(/\/idraulico\/padova<\/loc>/);
});
