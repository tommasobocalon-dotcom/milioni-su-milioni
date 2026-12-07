import { expect, test } from "@playwright/test";
import { ownIp } from "./client-ip";

test.use(ownIp());

/** Chi legge l'email sul telefono continua dal computer scrivendo il codice nella pagina rimasta aperta. */
test("conferma dell'email con il codice nella pagina dell'iscrizione", async ({ page }) => {
  const email = `codice-${Date.now()}@example.com`;
  await page.goto("/accedi");
  await page.getByRole("button", { name: "Crea account" }).click();
  await page.getByLabel(/^Nome e cognome/).fill("Marco Bianchi");
  await page.getByRole("textbox", { name: /^Email/ }).fill(email);
  await page.getByLabel(/^Password/).fill("password iniziale 1");
  await page.getByLabel(/^Accetto i termini/).check();
  await page.getByRole("button", { name: "Crea il tuo account" }).click();
  await expect(page.getByRole("heading", { name: "Controlla la tua email" })).toBeVisible();
  const code = (await page.getByText(/oppure usa il codice/).textContent())!.match(/(\d{6,10})/)![1];

  // Codice sbagliato: errore e si resta qui.
  const field = page.getByLabel(/Scrivi qui il codice/);
  await field.fill(code === "000000" ? "111111" : "000000");
  await page.getByRole("button", { name: "Conferma con il codice" }).click();
  await expect(page.getByText("Codice sbagliato o scaduto", { exact: false })).toBeVisible();

  // Codice giusto: si entra nell'area cliente.
  await field.fill(code);
  await page.getByRole("button", { name: "Conferma con il codice" }).click();
  await expect(page).toHaveURL(/\/area-cliente$/);
});
