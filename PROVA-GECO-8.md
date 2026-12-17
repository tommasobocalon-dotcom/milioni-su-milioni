# Prova GECO-8 e altri errori del database

Istruzioni per Claude. Quando l'utente scrive "esegui la prova GECO-8" (o "esegui PROVA-GECO-8.md"), segui questi passi
in ordine e alla fine scrivi il risultato con la tabella dell'ultima sezione.

Cosa controlla: dopo un cambio all'elenco aziende (gestionale → verifica di un'azienda) il sito non deve rallentare né
mostrare "Qualcosa non ha funzionato". Fino al 17/12/2026 succedeva sempre 54 secondi dopo aver tolto la verifica
(Sentry GECO-8, GECO-7, GECO-F, GECO-E; causa e correzione in `CLAUDE.md`, voce "Sito lento").

Dura circa 6 minuti. Tocca solo l'azienda di prova "Prova Piano Gratuito Giardini" e la lascia com'era: **non
verificata**, quindi fuori dal sito.

## 0. Prima di partire

1. Deploy di produzione riuscito per l'ultimo commit di `main`:
   ```bash
   gh api repos/tommasobocalon-dotcom/milioni-su-milioni/commits/$(git rev-parse origin/main)/statuses \
     --jq '[.[] | select(.target_url|test("geco-italia"))][0] | .state + " " + .description'
   ```
   Se non è `success`, fermati e dillo all'utente.
2. Situazione di partenza su Sentry (annota il numero di eventi e "SEEN" di GECO-8, GECO-7, GECO-F, GECO-E):
   ```bash
   sentry issue list gecoitalia/geco
   ```
3. Chrome (claude-in-chrome): apri una scheda nuova su
   `https://admin.gecoitalia.it/admin/partner/f40929d5-16d7-404c-ae07-db8a93a17f7e`.
   Se compare la richiesta della password del sito di prova o l'accesso al gestionale, **fermati e chiedi all'utente di
   entrare**: le password non le inserisce Claude.
4. Nella pagina dell'azienda deve esserci il pulsante "Segna come verificato" (azienda non verificata). Se c'è invece
   "Rimetti da verificare", l'azienda è già verificata: salta il punto 1 del ciclo e parti dal punto 3.

## 1. Il ciclo (farlo due volte)

I pulsanti del gestionale chiedono conferma con la finestra del browser, che blocca Chrome: prima del clic si disattiva
dalla pagina stessa con `window.confirm = () => true`.

1. **Rimetti la verifica.** Sulla pagina dell'azienda, con `javascript_tool`:
   ```js
   window.confirm = () => true;
   const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Segna come verificato');
   b ? (b.click(), 'verifica rimessa ' + new Date().toTimeString().slice(0, 8)) : 'pulsante non trovato'
   ```
2. Vai su `https://gecoitalia.it/trova-professionista?categoria=giardiniere`, avvia i caricamenti (script sotto) e
   aspetta **almeno 70 secondi** (oltre i 54 s del vecchio blocco). Poi leggi `window.__res`.
3. **Togli la verifica** (è il passo che falliva sempre). Torna sulla pagina dell'azienda e:
   ```js
   window.confirm = () => true;
   const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Rimetti da verificare');
   b ? (b.click(), 'verifica tolta ' + new Date().toTimeString().slice(0, 8)) : 'pulsante non trovato'
   ```
4. Vai su `https://gecoitalia.it/giardiniere/treviso` (ora deve dire "Pagina non trovata": è giusto, senza l'azienda di
   prova a Treviso non c'è nessun giardiniere), avvia i caricamenti, aspetta **almeno 70 secondi**, leggi `window.__res`.

Script dei caricamenti (gira nella pagina, il risultato resta in `window.__res`; lo strumento ha un limite di 45 s, per
questo non si aspetta dentro lo script):

```js
window.__res = 'in corso';
(async () => {
  const pages = ['/', '/trova-professionista', '/trova-professionista?categoria=giardiniere', '/giardiniere/treviso',
    '/idraulico/treviso', '/trova-casa', '/ispirazione', '/registrazione-partner'];
  const out = []; let n = 0, max = 0;
  for (let round = 0; round < 5; round++) {
    for (const p of pages) {
      const t0 = performance.now();
      const r = await fetch(p, { cache: 'no-store' });
      const html = await r.text();
      const ms = Math.round(performance.now() - t0);
      n++; max = Math.max(max, ms);
      if (/Qualcosa non ha funzionato|took too long/.test(html) || r.status >= 500 || ms > 3000) out.push(`${round} ${p} ${r.status} ${ms}ms`);
    }
    await new Promise(r => setTimeout(r, 4000));
  }
  const prova = (await (await fetch('/trova-professionista?categoria=giardiniere', { cache: 'no-store' })).text()).includes('Prova Piano Gratuito');
  window.__res = `${n} caricamenti, più lento ${max} ms\n` + (out.join('\n') || 'nessun errore') + '\nazienda di prova nei risultati: ' + prova;
})();
'avviato ' + new Date().toTimeString().slice(0, 8)
```

Per aspettare usa un ciclo `until [ "$(date +%H%M%S)" -ge HHMMSS ]; do sleep 5; done` in Bash (il `sleep` lungo da solo
è bloccato) oppure più `wait` da 10 s di Chrome.

Dopo la verifica rimessa l'azienda deve comparire nei risultati (`true`), dopo la verifica tolta no (`false`).

## 2. Controlli dopo ogni ciclo

1. Sentry: `sentry issue list gecoitalia/geco`. Nessun evento nuovo per GECO-8, GECO-7, GECO-F, GECO-E (né issue nuove
   con "use cache", "took too long", "statement timeout", "Failed query").
2. Log di Vercel (durano **un'ora**, piano Hobby: guardarli subito), in Chrome:
   `https://vercel.com/geco-italia/geco/logs?search=level%3A%28warning+OR+error+OR+fatal%29`
   Leggi gli orari delle righe con `javascript_tool`:
   ```js
   [...document.body.innerText.matchAll(/DEC \d+ (\d\d:\d\d:\d\d)/g)].map(m => m[1]).slice(0, 10).join(', ') || 'nessuna riga'
   ```
   Non devono esserci righe dopo l'inizio della prova. Se ci sono, aprile e cerca "use cache", "took too long",
   "Task timed out", "NEXT_STATIC_GEN_BAILOUT", "query_timeout", "Connection terminated".

## 3. Alla fine

- L'azienda di prova deve restare **non verificata** (pulsante "Segna come verificato" visibile). Se un passo si è
  fermato a metà, togli la verifica prima di chiudere.
- Chiudi le schede aperte per la prova.
- Non cambiare codice durante la prova. Se qualcosa fallisce, riporta i dati e proponi cosa fare.

## 4. Risultato da scrivere all'utente

| Ciclo | Passo | Caricamenti | Più lento | Errori pagina | Sentry nuovo | Log Vercel |
|---|---|---|---|---|---|---|
| 1 | verifica rimessa | | | | | |
| 1 | verifica tolta | | | | | |
| 2 | verifica rimessa | | | | | |
| 2 | verifica tolta | | | | | |

Esito: **superata** se nessuna riga ha errori, pagine sotto i 3 s, nessun evento nuovo su Sentry e nessun errore nei log
di Vercel. Altrimenti **non superata**, con orari, pagina e messaggio d'errore.

Riferimento, prova del 17/12/2026 dopo la correzione (driver `pg`, commit `352d04f`): due cicli, 133 caricamenti, il più
lento 1,3 s, nessun errore. Prima della correzione il passo "verifica tolta" falliva 3 volte su 3 (pagina fino a 53 s,
GECO-8 dopo 54 s).

Se dopo qualche giorno la prova continua a passare e Sentry è pulito, si possono chiudere le issue:
`sentry issue resolve gecoitalia/GECO-8` (e GECO-7, GECO-F, GECO-E, GECO-C, GECO-D), solo con l'ok dell'utente.
