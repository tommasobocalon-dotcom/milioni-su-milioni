import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { E2E_DATABASE_URL } from "../playwright.config";
import { ownIp } from "./client-ip";
import { signUpClient } from "./confirm-email";

// Telefono ed email diversi a ogni esecuzione, altrimenti la regola anti-duplicati (30 giorni) scatta.
const phone = () => `347 ${Math.floor(1_000_000 + Math.random() * 8_999_999)}`;
const email = () => `prova.e2e+${Date.now()}@example.com`;

test.use(ownIp());

/** Dalla prima schermata del modulo di Elettro Zanon fino ai contatti compilati, senza inviare. */
async function fillRequest(page: Page) {
  await page.getByLabel("Pronto intervento").check();
  await page.getByRole("button", { name: "Continua" }).click();
  await page.getByLabel("Tipo di immobile").selectOption("Appartamento");
  await page.getByRole("button", { name: "Continua" }).click();
  await page.getByLabel("Comune dell'intervento").fill("Padova");
  await page.getByLabel("Il prima possibile").check();
  await page.getByLabel("Qualsiasi orario").check();
  await page.getByRole("button", { name: "Continua" }).click();
  await page.getByLabel("Telefono").fill(phone());
  await page.getByRole("checkbox").first().check();
}

test("senza account non si invia una richiesta: ci si iscrive e si torna all'idraulico scelto", async ({ page }) => {
  await page.goto("/professionisti/padova/idraulico/rossi-impianti");
  await expect(page.getByRole("heading", { level: 1, name: "Rossi Impianti" })).toBeVisible();
  await page.getByRole("link", { name: "Richiedi contatto" }).first().click();

  // Senza account: niente modulo, solo l'invito a crearlo.
  await expect(page.getByRole("heading", { name: "Per inviare la richiesta serve un account" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Che lavoro ti serve?" })).toHaveCount(0);
  await page.getByRole("link", { name: "Crea il tuo account" }).click();
  await expect(page.getByText("Ti serve per inviare la richiesta")).toBeVisible();
  const address = email();
  await signUpClient(page, "Prova Automatica", address);
  await expect(page).toHaveURL(/\/richiesta\/rossi-impianti$/);

  // 1. Tipo di richiesta
  await expect(page.getByText("Passo 1 di 4")).toBeVisible();
  await page.getByLabel("Rifacimento bagno completo").check();
  await page.getByRole("button", { name: "Continua" }).click();

  // 2. Dettagli
  await page.getByLabel("Tipo di immobile").selectOption("Appartamento");
  await page.getByLabel("Metri quadri del bagno").fill("8");
  await page.getByLabel("Descrivi il lavoro").fill("Vasca da sostituire con doccia filo pavimento.");
  await page.getByRole("button", { name: "Continua" }).click();

  // 3. Luogo e tempi: "Mestre" è una frazione di Venezia
  await page.getByLabel("Comune dell'intervento").fill("Mestre");
  await page.getByLabel("Entro 3 mesi").check();
  await page.getByLabel("18:00 – 20:00").check();
  await page.getByRole("button", { name: "Continua" }).click();

  // 4. Contatti: nome ed email dell'account, l'email non si cambia
  await expect(page.getByLabel("Nome e cognome")).toHaveValue("Prova Automatica");
  await expect(page.getByRole("textbox", { name: /^Email/ })).toHaveValue(address);
  await expect(page.getByRole("textbox", { name: /^Email/ })).not.toBeEditable();
  await page.getByLabel("Telefono").fill(phone());
  await page.getByRole("checkbox").first().check();
  await page.getByRole("button", { name: "Invia la richiesta" }).click();

  await expect(page).toHaveURL(/\/richiesta\/inviata\//);
  await expect(page.getByRole("heading", { name: "Richiesta inviata!" })).toBeVisible();
  await expect(page.getByText(/Rossi Impianti ha ricevuto la tua richiesta/)).toBeVisible();
});

test("dopo l'iscrizione resta scelto il servizio da cui si era partiti", async ({ page }) => {
  await page.goto("/richiesta/elettro-zanon?servizio=pronto-intervento");
  await page.getByRole("link", { name: "Crea il tuo account" }).click();
  await signUpClient(page, "Cliente Servizio", email());
  await expect(page).toHaveURL(/\/richiesta\/elettro-zanon\?servizio=pronto-intervento$/);
  await expect(page.getByText("Passo 1 di 4")).toBeVisible();
});

test("se nel frattempo si è usciti dall'account il server rifiuta la richiesta", async ({ page }) => {
  await page.goto("/accedi?modo=registrati&next=/richiesta/elettro-zanon");
  const address = email();
  await signUpClient(page, "Cliente Uscito", address);
  await expect(page).toHaveURL(/\/richiesta\/elettro-zanon$/);
  await fillRequest(page);
  await page.context().clearCookies();
  await page.getByRole("button", { name: "Invia la richiesta" }).click();
  // La risposta del server aggiorna la pagina, che torna all'invito a entrare; nel database non resta niente.
  await expect(page.getByRole("heading", { name: "Per inviare la richiesta serve un account" })).toBeVisible();
  const sql = postgres(E2E_DATABASE_URL, { max: 1, onnotice: () => {} });
  const saved = await sql`select id from leads where client_email = ${address}`;
  await sql.end();
  expect(saved).toHaveLength(0);
  await expect(page).toHaveURL(/\/richiesta\/elettro-zanon$/);
});

test("un cliente non manda più di 3 richieste in 10 minuti", async ({ page }) => {
  await page.goto("/accedi?modo=registrati");
  await signUpClient(page, "Cliente Insistente", email());
  await expect(page).toHaveURL(/\/area-cliente$/);

  for (let i = 0; i < 4; i++) {
    await page.goto("/richiesta/elettro-zanon");
    await fillRequest(page);
    await page.getByRole("button", { name: "Invia la richiesta" }).click();
    if (i < 3) await expect(page).toHaveURL(/\/richiesta\/inviata\//);
  }
  await expect(page.getByText("Hai inviato molte richieste: riprova tra qualche minuto.")).toBeVisible();
  await expect(page).toHaveURL(/\/richiesta\/elettro-zanon$/);
});
