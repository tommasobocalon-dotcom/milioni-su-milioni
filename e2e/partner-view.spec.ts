import { expect, test } from "@playwright/test";
import { ownIp } from "./client-ip";
import { passAdminMfa } from "./admin-mfa";

/*
 * "Vedi come l'azienda" (PRD §10): dal gestionale il team apre l'Area Partner di un'azienda in sola lettura.
 * Solo letture: non cambia niente di Rossi Impianti.
 */

test.use(ownIp());

test("il team vede l'Area Partner di un'azienda in sola lettura, poi esce", async ({ page, request }) => {
  await page.goto("/admin/accedi");
  // In next dev la prima apertura compila e ricarica la pagina: si scrive solo a pagina ferma, o il campo si svuota.
  await page.waitForLoadState("networkidle");
  await page.getByRole("textbox", { name: /^Email/ }).fill("admin@gecoitalia.it");
  await page.getByLabel(/^Password/).fill("geco-demo-2026");
  await page.getByRole("button", { name: "Entra nel gestionale" }).click();
  await passAdminMfa(page);
  await page.goto("/admin/partner?q=Rossi");
  await page.getByRole("link", { name: /Rossi Impianti/ }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Rossi Impianti" })).toBeVisible();
  const adminPage = page.url();

  const link = page.waitForRequest(/\/area-partner\/vista\?t=/);
  await page.getByRole("button", { name: "Vedi come l'azienda" }).click();
  const linkUrl = (await link).url();
  await page.waitForURL(/\/area-partner$/);
  await expect(page.getByRole("status").filter({ hasText: "Vista del team, in sola lettura" })).toContainText("Rossi Impianti");

  // Il link usa e getta non apre una seconda volta.
  expect((await request.get(linkUrl, { maxRedirects: 0 })).status()).toBe(410);

  // Moduli disattivati: il profilo si legge ma non si salva.
  await page.goto("/area-partner/profilo/modifica");
  await expect(page.locator("main fieldset[disabled] button[type=submit]").first()).toBeDisabled();
  await expect(page.locator("main fieldset[disabled]").getByRole("textbox").first()).toBeDisabled();

  await page.getByRole("button", { name: "Esci dalla vista" }).click();
  await page.waitForURL(adminPage);
  // Chiusa la vista, l'Area Partner chiede di nuovo l'accesso aziende.
  await page.goto("/area-partner");
  await expect(page).toHaveURL(/\/accedi\/azienda/);

  await page.goto("/admin/registro?q=partner.view");
  await expect(page.getByRole("cell", { name: /Area Partner vista dal team/ }).first()).toBeVisible();
});

test("una vista scaduta non riporta in silenzio all'Area Partner di chi guarda", async ({ page, context }) => {
  // Chi guarda ha anche un suo accesso aziende (qui quello di Rossi Impianti).
  await page.goto("/accedi/azienda");
  await page.getByRole("textbox", { name: /^Email/ }).fill("mario@rossiimpianti.it");
  await page.getByLabel(/^Password/).fill("geco-demo-2026");
  await page.locator("form").getByRole("button", { name: "Accedi" }).click();
  await page.waitForURL(/\/area-partner/);

  // Una vista non più valida rimasta nel browser: si chiude e si torna al gestionale, non alla propria azienda.
  await context.addCookies([{ name: "geco_vista", value: "scaduta", url: page.url() }]);
  await page.goto("/area-partner/profilo/modifica");
  await expect(page).toHaveURL(/\/admin/);
  expect((await context.cookies()).some((c) => c.name === "geco_vista")).toBe(false);

  // Chiusa la vista, l'accesso aziende torna a valere.
  await page.goto("/area-partner");
  await expect(page).toHaveURL(/\/area-partner$/);
});
