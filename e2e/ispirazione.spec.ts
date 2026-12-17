import path from "node:path";
import { ownIp } from "./client-ip";
import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { E2E_DATABASE_URL } from "../playwright.config";

/**
 * Lavori in Ispirazione (12/11/2026): li pubblica solo l'azienda dall'Area Partner, da 2 a 8 foto con titolo e breve
 * descrizione; fino a 5 progetti con il Base, 25 con il Normal, senza limiti con il Premium. Foto vere da Unsplash
 * (e2e/fixtures/unsplash). Mario gestisce quattro aziende e passa dall'una all'altra con il menu "Azienda".
 */

const sql = postgres(E2E_DATABASE_URL, { max: 1, onnotice: () => {} });
const COMPANIES = {
  "bianchi-idrotermica": { name: "Bianchi Idrotermica", plan: "base" },
  "rossi-impianti": { name: "Rossi Impianti", plan: "normal" },
  "termoidraulica-brenta": { name: "Termoidraulica Brenta", plan: "premium" },
  "casa-veneta-immobiliare": { name: "Casa Veneta Immobiliare", plan: "normal" },
} as const;
type Slug = keyof typeof COMPANIES;
let ids: Record<Slug, string>;
let mario: string;
const started = new Date();

const photo = (name: string) => path.join(__dirname, "fixtures", "unsplash", `${name}.jpg`);
const photos = (kind: string, n: number) => Array.from({ length: n }, (_, i) => photo(`${kind}-${(i % 4) + 1}`));

/** Progetti finti già in bacheca, per arrivare vicino al limite del piano senza caricarli uno a uno. */
async function fillPortfolio(slug: Slug, count: number) {
  for (let i = 0; i < count; i++) {
    await sql`
      insert into portfolio_items (partner_id, kind, title, description, image_url, photos, sort_order)
      values (${ids[slug]}, 'work', ${`Lavoro di prova ${i + 1}`}, 'Progetto già in bacheca per il test dei limiti.',
              '/foto/categorie/idraulici.webp', ${sql.array(["/foto/categorie/idraulici.webp", "/foto/categorie/ristrutturazioni.jpg"])}, ${100 + i})`;
  }
}

test.use(ownIp());

test.beforeAll(async () => {
  const rows = await sql<{ id: string; slug: Slug }[]>`select id, slug from partners where slug in ${sql(Object.keys(COMPANIES))}`;
  ids = Object.fromEntries(rows.map((r) => [r.slug, r.id])) as typeof ids;
  [{ id: mario }] = await sql<{ id: string }[]>`select id from users where email = 'mario@rossiimpianti.it'`;
  for (const [i, [slug, c]] of Object.entries(COMPANIES).entries()) {
    const id = ids[slug as Slug];
    await sql`insert into partner_members (partner_id, user_id, role) values (${id}, ${mario}, 'owner') on conflict do nothing`;
    await sql`update partners set created_at = ${new Date(Date.UTC(2026, i, 1))}, account_status = 'active' where id = ${id}`;
    await sql`update subscriptions set status = 'cancelled' where partner_id = ${id}`;
    await sql`
      insert into subscriptions (partner_id, plan_id, period, status, current_period_start, current_period_end)
      select ${id}, id, 'monthly', 'active', now(), now() + interval '30 days' from plans where code = ${c.plan}`;
    await sql`delete from portfolio_items where partner_id = ${id}`;
  }
});

test.afterAll(async () => {
  for (const slug of Object.keys(COMPANIES) as Slug[]) {
    await sql`delete from portfolio_items where partner_id = ${ids[slug]} and created_at >= ${started}`;
    if (slug !== "rossi-impianti") await sql`delete from partner_members where partner_id = ${ids[slug]} and user_id = ${mario}`;
  }
  await sql.end();
});

async function login(page: Page) {
  await page.goto("/accedi/azienda");
  await page.getByRole("textbox", { name: /^Email/ }).fill("mario@rossiimpianti.it");
  await page.getByLabel(/^Password/).fill("geco-demo-2026");
  await page.locator("form").getByRole("button", { name: "Accedi" }).click();
  await expect(page).toHaveURL(/\/area-partner$/);
}

async function choose(page: Page, slug: Slug) {
  await page.getByLabel("Azienda", { exact: true }).selectOption({ label: COMPANIES[slug].name });
  await Promise.all([page.waitForResponse((r) => r.request().method() === "POST"), page.getByRole("button", { name: "Gestisci questa" }).click()]);
  await page.goto("/area-partner/lavori");
  await expect(page.getByLabel("Azienda", { exact: true }).locator("option[selected]")).toHaveText(COMPANIES[slug].name);
}

/**
 * Compila e invia il modulo "Aggiungi un lavoro" (o "Aggiungi un immobile" per le agenzie).
 * In Ispirazione solo con la casella spuntata (20/11/2026): qui spuntata, salvo `inspiration: false`.
 */
async function publish(page: Page, p: { title: string; description: string; files: string[]; inspiration?: boolean }) {
  await page.getByLabel(/^Titolo/).fill(p.title);
  await page.getByLabel(/^Foto/).setInputFiles(p.files);
  await page.getByLabel(/^Descrizione/).fill(p.description);
  await page.getByRole("checkbox", { name: /Mostra anche nella pagina Ispirazione/ }).setChecked(p.inspiration ?? true);
  await page.getByRole("button", { name: "Pubblica il lavoro" }).click();
}

/** Pubblicato: il lavoro compare nell'elenco della scheda (il messaggio di conferma resta dal lavoro precedente). */
async function published(page: Page, title: string) {
  await expect(page.getByRole("region", { name: "Elementi del portfolio" }).getByText(title, { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Lavoro pubblicato nella tua scheda e in Ispirazione")).toBeVisible();
}

/** Errore del modulo (la pagina ha anche l'annuncio delle navigazioni di Next con ruolo alert). */
const formError = (page: Page) => page.locator("form").getByRole("alert");

test("solo le aziende pubblicano: da fuori l'Area Partner chiede l'accesso aziende", async ({ page }) => {
  await page.goto("/ispirazione");
  await expect(page.getByRole("link", { name: "Pubblica i tuoi lavori" })).toHaveAttribute("href", "/area-partner/lavori");
  await expect(page.getByLabel(/^Foto/)).toHaveCount(0);
  await page.goto("/area-partner/lavori");
  await expect(page).toHaveURL(/\/accedi\/azienda/);
});

test("un lavoro vuole da 2 a 8 foto, un titolo e una breve descrizione", async ({ page }) => {
  await login(page);
  await choose(page, "rossi-impianti");

  await publish(page, { title: "Caldaia sostituita", description: "Caldaia a condensazione nuova.", files: photos("bagno", 1) });
  await expect(formError(page)).toHaveText("Carica almeno 2 foto del lavoro");
  await publish(page, { title: "Caldaia sostituita", description: "Caldaia a condensazione nuova.", files: photos("bagno", 9) });
  await expect(formError(page)).toHaveText("Al massimo 8 foto per progetto");
  expect((await sql`select 1 from portfolio_items where partner_id = ${ids["rossi-impianti"]}`).length).toBe(0);

  // Titolo e descrizione sono obbligatori (il browser non invia il modulo senza).
  await expect(page.getByLabel(/^Titolo/)).toHaveAttribute("required", "");
  await expect(page.getByLabel(/^Descrizione/)).toHaveAttribute("required", "");
  await expect(page.getByLabel(/^Descrizione/)).toHaveAttribute("maxlength", "300");

  // Esattamente 8 foto: pubblicato, nella scheda e in Ispirazione con tutte le foto.
  await publish(page, {
    title: "Bagno rifatto a Noale",
    description: "Demolizione, impianto idraulico nuovo, piatto doccia filo pavimento e mobile sospeso. Lavoro finito in dieci giorni.",
    files: photos("bagno", 8),
  });
  await published(page, "Bagno rifatto a Noale");
  const [row] = await sql<{ photos: string[]; image_url: string }[]>`select photos, image_url from portfolio_items where partner_id = ${ids["rossi-impianti"]}`;
  expect(row.photos).toHaveLength(8);
  expect(row.image_url).toBe(row.photos[0]);

  await page.goto("/ispirazione");
  const card = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Bagno rifatto a Noale" }) });
  await expect(card.getByText("8 foto")).toBeVisible();
  // Nel riquadro tutte le foto, da scorrere di lato con le frecce senza aprire il lavoro (13/11/2026).
  const cardStrip = card.getByRole("region", { name: /Bagno rifatto a Noale: 8 foto/ });
  await expect(cardStrip.getByRole("img")).toHaveCount(8);
  await card.getByRole("button", { name: "Foto successiva" }).click();
  await expect.poll(() => cardStrip.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  await expect(page).toHaveURL(/\/ispirazione$/);
  await expect(card.getByText(/Demolizione, impianto idraulico nuovo/)).toBeVisible();
  await expect(card.getByRole("link", { name: "Rossi Impianti" })).toBeVisible();

  await card.getByRole("link", { name: "Bagno rifatto a Noale", exact: true }).click();
  await expect(page).toHaveURL(/\/ispirazione\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name: "Bagno rifatto a Noale" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Il lavoro" }).getByText(/Demolizione, impianto idraulico nuovo/)).toBeVisible();
  // Le foto si scorrono di lato, anche con le frecce.
  const strip = page.getByRole("region", { name: /Bagno rifatto a Noale: 8 foto/ });
  await expect(strip.getByRole("img")).toHaveCount(8);
  await page.getByRole("button", { name: "Foto successiva" }).click();
  await expect.poll(() => strip.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  await expect(page.getByRole("button", { name: "Mostra la foto 2" })).toHaveAttribute("aria-current", "true");
  // Niente prezzi: si chiede il contatto all'azienda.
  await expect(page.getByRole("link", { name: "Richiedi contatto" })).toHaveAttribute("href", "/richiesta/rossi-impianti");
});

test("senza la casella spuntata il lavoro resta solo nella scheda, e si può mettere in Ispirazione dopo", async ({ page }) => {
  await login(page);
  await choose(page, "rossi-impianti");
  await publish(page, {
    title: "Scaldabagno sostituito a Spinea",
    description: "Scaldabagno elettrico tolto, al suo posto una pompa di calore da 200 litri.",
    files: photos("bagno", 2),
    inspiration: false,
  });
  const list = page.getByRole("region", { name: "Elementi del portfolio" });
  const item = list.getByRole("listitem").filter({ hasText: "Scaldabagno sostituito a Spinea" });
  await expect(item).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Lavoro pubblicato nella tua scheda", { exact: true })).toBeVisible();
  await expect(item.getByText(/Solo nella scheda/)).toBeVisible();
  const [row] = await sql<{ id: string; in_inspiration: boolean }[]>`
    select id, in_inspiration from portfolio_items where title = 'Scaldabagno sostituito a Spinea'`;
  expect(row.in_inspiration).toBe(false);

  // Nella scheda pubblica c'è, in Ispirazione no (né in elenco né con il suo indirizzo).
  await page.goto("/professionisti/padova/idraulico/rossi-impianti");
  await expect(page.getByText("Scaldabagno sostituito a Spinea").first()).toBeVisible();
  await page.goto("/ispirazione");
  await expect(page.getByRole("heading", { name: "Scaldabagno sostituito a Spinea" })).toHaveCount(0);
  // La pagina del lavoro arriva in streaming: notFound() dà la pagina "non c'è" (con stato 200, come per ogni id sconosciuto).
  await page.goto(`/ispirazione/${row.id}`);
  await expect(page.getByRole("heading", { level: 1, name: "Questa pagina non c'è" })).toBeVisible();

  // Dall'elenco dei lavori si mette in Ispirazione in un secondo momento.
  await page.goto("/area-partner/lavori");
  await item.getByRole("button", { name: /^Metti in Ispirazione/ }).click();
  await expect(item.getByText(/Nella scheda e in Ispirazione/)).toBeVisible();
  await page.goto("/ispirazione");
  await expect(page.getByRole("heading", { name: "Scaldabagno sostituito a Spinea" })).toBeVisible();
});

test("piano Base: al massimo 5 progetti", async ({ page }) => {
  await login(page);
  await choose(page, "bianchi-idrotermica");
  const works = [
    ["Bagno rinnovato a Treviso", "bagno", 2],
    ["Cucina con impianto nuovo", "cucina", 3],
    ["Pareti del soggiorno ripitturate", "pittura", 4],
    ["Doccia al posto della vasca", "bagno", 2],
    ["Lavello e scarichi della cucina", "cucina", 2],
  ] as const;
  for (const [title, kind, n] of works) {
    await publish(page, { title, description: `${title}: lavoro completo, dal sopralluogo alla pulizia finale.`, files: photos(kind, n) });
    await published(page, title);
  }
  await expect(page.getByText("5 di 5 progetti del piano Base")).toBeVisible();
  await publish(page, { title: "Sesto lavoro", description: "Questo non entra nel piano Base.", files: photos("pittura", 2) });
  await expect(formError(page)).toHaveText("Il piano Base include fino a 5 progetti: elimina un progetto o cambia piano");
  expect((await sql`select 1 from portfolio_items where partner_id = ${ids["bianchi-idrotermica"]}`).length).toBe(5);
});

test("piano Normal: al massimo 25 progetti", async ({ page }) => {
  await sql`delete from portfolio_items where partner_id = ${ids["rossi-impianti"]}`;
  await fillPortfolio("rossi-impianti", 24);
  await login(page);
  await choose(page, "rossi-impianti");
  await publish(page, { title: "Cucina su misura a Mestre", description: "Smontaggio della vecchia cucina, impianti e montaggio della nuova.", files: photos("cucina", 4) });
  await published(page, "Cucina su misura a Mestre");
  await expect(page.getByText("25 di 25 progetti del piano Normal")).toBeVisible();
  await publish(page, { title: "Ventiseiesimo lavoro", description: "Questo non entra nel piano Normal.", files: photos("cucina", 2) });
  await expect(formError(page)).toHaveText("Il piano Normal include fino a 25 progetti: elimina un progetto o cambia piano");
});

test("piano Premium: progetti senza limiti", async ({ page }) => {
  await fillPortfolio("termoidraulica-brenta", 30);
  await login(page);
  await choose(page, "termoidraulica-brenta");
  await expect(page.getByText("Progetti senza limiti con il piano Premium")).toBeVisible();
  await publish(page, {
    title: "Facciata e cappotto termico",
    description: "Ponteggio, cappotto da 12 cm, intonaco e tinteggiatura della facciata di una bifamiliare.",
    files: photos("cantiere", 6),
  });
  await published(page, "Facciata e cappotto termico");
  expect((await sql`select 1 from portfolio_items where partner_id = ${ids["termoidraulica-brenta"]}`).length).toBe(31);
});

test("un'agenzia pubblica un immobile con le foto e compare in Ispirazione", async ({ page }) => {
  await login(page);
  await choose(page, "casa-veneta-immobiliare");
  await expect(page.getByRole("heading", { name: "Aggiungi un immobile" })).toBeVisible();
  await publish(page, {
    title: "Trilocale luminoso in centro",
    description: "Ristrutturato, due camere, soggiorno con cucina a vista e terrazzo.",
    files: photos("casa", 3),
  });
  await published(page, "Trilocale luminoso in centro");
  await page.goto("/ispirazione");
  const card = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Trilocale luminoso in centro" }) });
  await expect(card.getByText("3 foto")).toBeVisible();
  await expect(card.getByRole("link", { name: "Casa Veneta Immobiliare" })).toBeVisible();

  // Filtri (13/11/2026): agenzie per operazione, professionisti per tipo.
  const filters = page.getByRole("navigation", { name: "Filtra i lavori" });
  const trilocale = page.getByRole("heading", { name: "Trilocale luminoso in centro" });
  await filters.getByRole("link", { name: "Agenzie" }).click();
  await expect(page).toHaveURL(/tipo=agenzie/);
  await expect(trilocale).toBeVisible();
  await filters.getByRole("link", { name: "In affitto" }).click();
  await expect(page.getByText("Ancora nessun lavoro con questo filtro.")).toBeVisible();
  await expect(trilocale).toHaveCount(0);
  await filters.getByRole("link", { name: "In vendita" }).click();
  await expect(trilocale).toBeVisible();
  await filters.getByRole("link", { name: "Professionisti" }).click();
  await expect(filters.getByRole("link", { name: "Idraulici" })).toBeVisible();
  await expect(trilocale).toHaveCount(0);
});

test("un'agenzia pubblica un immobile all'asta: etichetta in scheda e filtro suo in Ispirazione", async ({ page }) => {
  await login(page);
  await choose(page, "casa-veneta-immobiliare");
  // Oltre a vendita e affitto (15/11/2026): asta, affitto con riscatto, nuda proprietà, affitto transitorio.
  const contract = page.getByLabel(/^Contratto/);
  for (const label of ["Vendita", "Affitto", "Asta", "Affitto con riscatto", "Nuda proprietà", "Affitto transitorio"])
    await expect(contract.getByRole("option", { name: label, exact: true })).toBeAttached();
  await contract.selectOption({ label: "Asta" });
  await page.getByLabel(/^Prezzo/).fill("180000");
  await publish(page, { title: "Villetta all'asta a Mestre", description: "Asta giudiziaria, villetta a schiera con giardino e garage.", files: photos("casa", 2) });
  // Con il prezzo la riga dell'elenco è "titolo · prezzo": la base d'asta non è un canone, quindi niente "/mese".
  await expect(page.getByRole("region", { name: "Elementi del portfolio" }).getByText("Villetta all'asta a Mestre · 180.000 €", { exact: true })).toBeVisible({ timeout: 15_000 });
  const [row] = await sql<{ contract: string }[]>`select contract from portfolio_items where title = 'Villetta all''asta a Mestre'`;
  expect(row.contract).toBe("auction");

  await page.goto("/ispirazione?tipo=agenzie");
  const filters = page.getByRole("navigation", { name: "Filtra i lavori" });
  const villetta = page.getByRole("heading", { name: "Villetta all'asta a Mestre" });
  await filters.getByRole("link", { name: "In vendita" }).click();
  await expect(villetta).toHaveCount(0);
  await filters.getByRole("link", { name: "All'asta" }).click();
  await expect(page).toHaveURL(/operazione=asta/);
  await expect(villetta).toBeVisible();

  await page.getByRole("listitem").filter({ has: villetta }).getByRole("link", { name: "Casa Veneta Immobiliare" }).click();
  await expect(page.getByText("All'asta", { exact: true }).first()).toBeVisible();
});

test("senza un piano attivo non si pubblica", async ({ page }) => {
  await sql`update subscriptions set status = 'cancelled' where partner_id = ${ids["termoidraulica-brenta"]}`;
  try {
    await login(page);
    await choose(page, "termoidraulica-brenta");
    await publish(page, { title: "Lavoro senza piano", description: "Non deve essere pubblicato.", files: photos("cantiere", 2) });
    await expect(formError(page)).toHaveText("Attiva un piano per pubblicare i tuoi lavori");
  } finally {
    await sql`
      insert into subscriptions (partner_id, plan_id, period, status, current_period_start, current_period_end)
      select ${ids["termoidraulica-brenta"]}, id, 'monthly', 'active', now(), now() + interval '30 days' from plans where code = 'premium'`;
  }
});
