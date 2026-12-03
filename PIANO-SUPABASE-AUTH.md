# Piano: passaggio a Supabase Auth

Stato: **approvato il 2 dicembre 2026** con i consigli su D1–D5 (D1: i due accessi clienti e aziende restano separati).
Fase 0 e fase 1 fatte (2/12/2026: Supabase in locale per sviluppo e test, 43 migrazioni e dati di esempio senza modifiche, test unitari ed e2e verdi).
Fase 2 fatta (2/12/2026: account di esempio anche in Supabase Auth, stesso id).
**Fase 10 fatta (3/12/2026): Supabase Auth online**, provato dal cliente (accesso, recupero password, verifica in due
passaggi, gestionale). Fasi 3 e 4 fatte (2/12/2026, sul sito in locale): vedi "Esito delle fasi 3-4" qui sotto.
Fasi 5-8 fatte (2/12/2026): vedi "Esito delle fasi 5-8".
Fase 9 fatta (2/12/2026): 414 test unitari verdi; e2e completi (110) rilanciati, poi i 76 toccati di nuovo dopo le
correzioni, tutti verdi; build di produzione ok. Revisione di sicurezza fatta da Claude in questa sessione (senza agenti
né Codex; si possono aggiungere prima del lancio). Correzioni nate dalla revisione: la conferma dell'email parte da un
pulsante (`/accedi/conferma-email`) e non dall'apertura del link, che gli antivirus delle caselle aziendali fanno da
soli e che avrebbe annullato la password di chi si era appena iscritto; `/auth/verifica-email` rimanda lì. Negli e2e
ogni file ha un suo IP finto (`e2e/client-ip.ts`): la suite superava il limite di 50 accessi ogni 15 minuti per IP.
Non fatto: Kali (il server di prova di Kali non ha Supabase, quindi niente accessi da provare lì); prova a mano di
Google (serve l'URI di Supabase su Google Cloud Console). Kali non serve più (deciso dal cliente il 2/12/2026).
Anche `/registrazione-partner` e `requireUser("business")` chiedono il codice a chi ha la verifica in due passaggi
attiva, come `requirePartner`. D3 (accesso dei clienti con codice via email, senza password) scartata dal cliente il
2/12/2026: restano email e password (e Google).
Revisione del 2-3/12/2026 (Codex in sola lettura + agente di sicurezza Claude; 5 agenti di prova sul sito locale):
corretti 1) account preparati direttamente su Supabase con la chiave pubblica (alla registrazione un utente Supabase
senza riga in `users` si cancella e si ricrea; con Google la password si toglie), 2) cookie d'area firmato HMAC
(`areaToken` in session.ts, chiave da `SUPABASE_SECRET_KEY`): una sessione ottenuta parlando direttamente con
Supabase non apre nessuna area, 3) conferma email da un altro browser: password annullata subito dopo la conferma con controllo dell'errore
(non prima: cambiare la password annulla anche il link di conferma in Supabase), 4) gestionale vuole verifica attiva e `aal2`, 5) anteprima della scheda e `requireUser`
dell'area aziende chiedono il codice, 6) sessione del link di recupero chiusa se il cambio password fallisce,
7) import con controllo dei conflitti ed errore in uscita, 8) account di esempio in Supabase solo in locale,
9) durata dei cookie di Supabase limitata a 30 giorni nell'adattatore (la libreria ignorava `cookieOptions.maxAge`),
10) in attivazione della verifica il fattore deve essere dell'utente stesso. Rischi accettati: la chiave segreta
come apikey nel client di sessione (serve per `Sb-Forwarded-For`); chi prova password direttamente su Supabase salta il
nostro blocco dopo 10 errori (restano i limiti di Supabase per IP, e senza cookie firmato non entra comunque); al
rilascio controllare che Vercel riscriva `x-forwarded-for`.
Fase 10: script `scripts/auth-import-users.ts` (crea in Supabase Auth gli utenti di `users` che mancano, stesso id,
senza password: si entra con "Password dimenticata"; `--account-prova` rimette la password di prova all'account
azienda di esempio, solo per il sito di prova), passi nei pannelli in DEPLOY.md, Passo 1 (variabili anche nella
tabella del Passo 3). Pannelli configurati il 3/12/2026; l'import gira a ogni deploy prima della build (`vercel.json`),
perché la `DATABASE_URL` di produzione su Vercel è un segreto illeggibile. Manca solo il push.

## Esito delle fasi 5-8 (2/12/2026)

- **Google (5)**: lo gestisce Supabase (`/auth/google` → `signInWithOAuth` con PKCE e scope `openid`, ritorno
  `/auth/google/callback` → `exchangeCodeForSession`). Prima che l'area si apra, `acceptGoogleLogin`
  (`src/lib/auth/google.ts`) rimette le nostre regole: account nuovo = riga in `users` con lo stesso id; collegamento a
  un account esistente solo con Gmail o Workspace (`hd`, che Supabase salva in `identity_data.custom_claims` quando
  Google manda l'id_token; verificato nel codice di Supabase Auth), altrimenti l'identità Google si toglie e la
  sessione si chiude; account mai confermato = password tolta e altre sessioni chiuse. Pulsante "Continua con Google"
  attivo solo se Supabase ha Google acceso (`/auth/v1/settings`). In locale Google è acceso nella copia di sviluppo
  con le chiavi di `.env.local`; **da provare a mano**: su Google Cloud Console va aggiunto l'URI
  `http://127.0.0.1:54321/auth/v1/callback` (e online `https://jemsdfbpwuacfatququz.supabase.co/auth/v1/callback`).
- **Verifica in due passaggi (6)**: TOTP di Supabase (QR o chiave, codice di 6 cifre). Gestionale: obbligatoria
  (`requireAdmin` vuole `aal2`, altrimenti `/admin/due-passaggi`, dove la si attiva al primo accesso). Aziende:
  facoltativa, proposta al titolare nella home dell'Area Partner; chi l'ha attivata dà il codice a ogni accesso
  (`requirePartner` → `/accedi/due-passaggi`). Telefono perso: il team la toglie dalla scheda dell'azienda nel
  gestionale ("Togli la verifica in due passaggi", registro `user.mfa_reset`, sessioni chiuse); un amministratore la
  chiede a un altro amministratore. Niente codici di riserva (Supabase non li ha). Blocco dopo 10 codici sbagliati in
  15 minuti (`auth.mfa_failed`). L'admin di esempio ha la chiave `GECODEMOADMIN234` solo nei database locali (seed),
  gli e2e calcolano il codice (`e2e/admin-mfa.ts`). Provato dal vivo: dopo il codice l'id della sessione non cambia.
- **Account e privacy (7)**: eliminando l'account si cancella anche l'utente di Supabase; la pulizia notturna toglie
  le sessioni di Supabase oltre i 30 giorni; cookie di Supabase a 30 giorni come scritto nell'informativa. Export,
  consenso e conservazione invariati; l'informativa elenca già Supabase, niente da cambiare.
- **Pulizia (8)**: tolti `src/lib/auth/oauth.ts`, `src/lib/domain/oauth.ts`, `src/lib/domain/auth-token.ts` (e
  test), l'hash scrypt di `password.ts`, il ponte `createSession`, le variabili Apple; `GOOGLE_*` servono solo a
  Supabase in locale. Tabelle `sessions`, `auth_tokens` e colonna `users.password_hash` restano solo come storico.
- Accesso senza password con codice via email per i clienti (decisione D3): scartato dal cliente il 2/12/2026.

## Esito delle fasi 3-4 (2/12/2026)

- Sessione: `src/lib/auth/session.ts` (`currentClaims` = `getClaims()`, sessione cercata in `auth.sessions`, cookie
  d'area `geco_area_cliente` / `geco_area_azienda` con l'id della sessione Supabase; `enterArea` dopo ogni accesso,
  `destroySession` chiude la sessione Supabase all'uscita dall'ultima area). Client in `src/lib/supabase/ssr.ts`
  (anche per il proxy) e `server.ts`; rinnovo dei cookie in `src/proxy.ts`.
- Azioni in `src/app/accedi/actions.ts`: accesso con `signInWithPassword` (restano blocco dopo 10 errori, avviso al
  team, limite per IP); registrazione con `generateLink({ type: "signup" })` e schermata "Controlla la tua email":
  **si entra solo dopo la conferma** (cambio visibile: prima si entrava subito con l'avviso "conferma la tua email");
  chi accede con l'email non confermata riceve un link nuovo (al massimo 3 all'ora, registro in `audit_logs`).
- Conferma: `/auth/verifica-email?token=` (`verifyOtp`), si entra solo dal browser con il cookie `geco_iscrizione`;
  da un altro browser password casuale, sessioni chiuse e "scegli la password" (account preparati con l'email di un altro).
- Recupero: link `recovery` di Supabase, validità mostrata prima dell'uso leggendo `auth.one_time_tokens`.
  Scoperto provando: **cambiare la password dall'amministrazione chiude tutte le sessioni dell'account**, anche quella
  appena aperta dal link, quindi dopo il cambio si rientra con `signInWithPassword`. Sempre provando: un link
  "magiclink" su un account mai confermato lo conferma e ne toglie la password (Supabase, contro gli account preparati).
- Google: resta `oauth.ts`; i nuovi account nascono anche in Supabase Auth (confermati, stesso id), la sessione si apre
  con `createSession` (magiclink generato e usato dal server).
- Account eliminato dall'area cliente: si cancella anche l'utente di Supabase Auth (anticipo della fase 7).
- `users.email_verified_at` resta la nostra copia di "email confermata" (gestionale, privacy, avvisi), scritta alla conferma.
- Limiti di Supabase per IP: le chiamate partono dal server, quindi passiamo l'IP vero in `Sb-Forwarded-For` (chiave
  segreta). In locale limiti alzati a 2000 in `config.jsonc`; online va attivata l'opzione nel pannello (DEPLOY.md).
- Test: 427 unitari (`oauth-link.test.ts` ora controlla password e sessioni in Supabase Auth); e2e degli accessi verdi
  (aiuto `e2e/confirm-email.ts` per aprire il link di conferma). Il server e2e usa la copia di Supabase dei test
  (`NEXT_PUBLIC_SUPABASE_URL` in `playwright.config.ts`), prima prendeva quella di sviluppo da `.env.local`.
- Limiti noti: il server di prova di Kali (PostgreSQL integrato, senza Supabase) non ha più gli accessi; le tabelle
  `sessions` e `auth_tokens` restano solo come storico (pulizia in fase 8).

## Esito della fase 0 (documentazione ufficiale Supabase, 2/12/2026)

- **Next.js 16**: la guida usa `proxy.ts` per rinnovare le sessioni; pacchetti `@supabase/supabase-js` e `@supabase/ssr`;
  variabili `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (chiave "publishable", non più "anon").
- **Sul server mai `getSession()`** (legge il cookie senza verificarlo): `getClaims()`, che verifica la firma del token.
  Il token vale 1 ora anche dopo l'uscita: per gestionale e permessi controlliamo anche che la sessione (`session_id`)
  esista ancora in `auth.sessions`, così un accesso revocato si chiude subito.
- **Collegamento automatico** degli accessi con la stessa email: sempre attivo, non si spegne. Supabase toglie da solo le
  identità non confermate dell'account (protezione dagli account preparati con l'email di un altro, come oggi). La nostra
  regola in più (Google collega un account esistente solo con Gmail o Workspace) resta con un controllo nel ritorno da
  Google: se non vale, l'identità Google viene scollegata e si chiede email e password.
- **Password già rubate** (HaveIBeenPwned): solo piano Pro. Le password le salva Supabase con bcrypt.
- **Durata massima e inattività delle sessioni, una sola sessione per utente**: solo piano Pro.
- Uscita: le sessioni vengono tolte da `auth.sessions`.

## Progetto tecnico delle fasi 3-4 (deciso il 2/12/2026)

- **Client**: `src/lib/supabase/server.ts` (`createServerClient` di `@supabase/ssr` con `cookies()` di Next, getAll/setAll)
  e `src/lib/supabase/admin.ts` (già fatto). Rinnovo dei cookie in `src/proxy.ts` con `getClaims()`.
- **Chi è l'utente**: `getSessionUser(audience)` = `getClaims()` (firma verificata) + la sessione `session_id` deve
  esistere in `auth.sessions` + riga in `users` con lo stesso id. Mai `getSession()` lato server.
- **Due accessi separati (D1)**: una sola sessione Supabase per browser più due cookie nostri httpOnly
  `geco_area_cliente` e `geco_area_azienda`, messi dalla pagina da cui si entra. `getSessionUser("business")` vuole la
  sessione **e** il cookie dell'area aziende. Uscire da un'area toglie il suo cookie; uscire dall'ultima chiude la
  sessione Supabase. Falsificare il cookie non dà niente in più: è sempre lo stesso account, e i permessi (azienda,
  admin) restano controllati sul database. Il gestionale (admin.gecoitalia.it) ha comunque cookie suoi, per dominio.
- **Email nostre, token di Supabase**: conferma e recupero con `auth.admin.generateLink` (tipo `signup` / `recovery`):
  dal risultato si prende `hashed_token` e si manda l'email con i nostri testi (Brevo, `src/lib/notify`, link di prova
  a schermo in sviluppo come oggi). I link portano alle nostre pagine, che chiamano `verifyOtp({ token_hash, type })`.
  Niente SMTP di Supabase.
- **Registrazione**: `generateLink({ type: "signup", email, password })` crea l'utente non confermato; riga in `users`
  con lo stesso id; cookie `geco_iscrizione` con l'id, per riconoscere il browser di chi si è iscritto. Si entra solo
  dopo la conferma (enable_confirmations).
- **Account preparati con l'email di un altro**: alla conferma, se il browser non ha `geco_iscrizione` di quell'utente,
  password cambiata con una casuale, altre sessioni chiuse e si passa a "scegli la password" (come oggi).
- **Accesso con password**: `signInWithPassword`; restano il blocco dopo 10 errori (registro in `audit_logs`),
  l'avviso al team, Turnstile, i messaggi in italiano; "email non confermata" con il tasto per rimandare il link.
- **Google** (anche prima della fase 5): resta il nostro `oauth.ts` con la regola Gmail/Workspace; per aprire la
  sessione Supabase dopo il ritorno da Google si usa `generateLink({ type: "magiclink" })` + `verifyOtp` lato server.
  Lo stesso ponte serve dove oggi si chiama `createSession(userId)`.
- **Recupero password**: link `recovery` → `/accedi/nuova-password?token_hash=…` → `verifyOtp` + `updateUser({ password })`
  + `signOut({ scope: "others" })`.

## Obiettivo

Affidare a Supabase Auth la parte "chi sei" (account, password, sessioni, email di conferma e recupero, Google, verifica
in due passaggi) e tenere nostra la parte "cosa puoi fare" (ruoli, aziende, permessi, regole del database).

Lo facciamo **prima del lancio** perché oggi ci sono solo utenti di prova: niente password vere da migrare e nessun
cliente o azienda pagante da disturbare.

## Il principio che tiene basso il rischio

Tutte le pagine e le azioni passano già da poche funzioni in `src/lib/auth/session.ts`:

| Funzione | Usata in |
|---|---|
| `requirePartner()` | 21 file (Area Partner) |
| `requireAdmin()` | 18 file (gestionale) |
| `getSessionUser()`, `getAnySessionUser()`, `requireUser()` | 12 file (area cliente, assistenza, conferme) |

Cambiamo **solo l'interno** di queste funzioni: invece di leggere la nostra tabella `sessions`, chiedono a Supabase chi è
l'utente. Tutto il resto resta com'è:

- le regole del database (`asPartner` / `asClient`, ruoli `geco_partner` e `geco_client`, RLS) non cambiano: continuano
  a ricevere l'azienda o l'utente dalla sessione;
- "Vedi come l'azienda", l'azienda scelta tra più aziende, i permessi del titolare e dei collaboratori non cambiano;
- le pagine di accesso restano le nostre, con lo stesso aspetto.

## Cosa otteniamo

- **Verifica in due passaggi** (codice da app tipo Google Authenticator), pronta.
- **Accesso con codice via email senza password**, per i clienti che entrano di rado (facoltativo).
- **Password già rubate in altri siti rifiutate** alla registrazione (funzione del piano Pro, da verificare).
- **Pannello utenti** di Supabase: bloccare, disconnettere, cancellare un utente.
- **Altri accessi** (Apple, Microsoft) attivabili dal pannello quando serviranno.
- **Meno codice di sicurezza nostro da mantenere**: password, sessioni e token li segue Supabase.

## Decisioni da prendere prima di partire

| # | Decisione | Consiglio |
|---|---|---|
| D1 | Clienti e aziende: restano **due accessi separati** come oggi (entrare da una parte non apre l'altra) o **un solo accesso** per entrambe le aree? | **Restano separati**, come deciso a novembre. Una sola sessione Supabase più un nostro segno "area clienti / area aziende" impostato dalla pagina da cui si entra. Costa poco e i test esistenti restano validi. |
| D2 | Verifica in due passaggi: obbligatoria per chi? | **Obbligatoria per il gestionale**, **facoltativa ma consigliata per i titolari** delle aziende (proposta al primo accesso), non per i clienti. |
| D3 | Accesso senza password (codice via email) per i clienti? | **Sì, come alternativa** alla password. Non per le aziende. |
| D4 | Ambiente di sviluppo e test | **Supabase in locale con Docker** (Supabase CLI) al posto dell'attuale PostgreSQL integrato: stesso sistema della produzione, test e2e affidabili. In alternativa un secondo progetto Supabase "sviluppo" a Francoforte. |
| D5 | Utenti di prova esistenti | **Ricreati dal seed** (account di esempio) e, per chi si è iscritto a mano sul sito di prova, "reimposta la password". Nessuna migrazione delle password. |

## Fasi

Stime in giorni di lavoro. Ogni fase si chiude con i suoi test; il sito online cambia solo alla fase 10.

**0. Verifiche e configurazione (1 giorno)**

- Ricontrollare sulla documentazione ufficiale di Supabase (non a memoria) i punti delicati:
  - collegamento automatico di Google a un account esistente con la stessa email, che deve rispettare la nostra regola
    (solo Gmail o dominio Workspace);
  - conferma email obbligatoria e comportamento degli account non confermati (furto preparato in anticipo);
  - controllo delle password rubate (piano Pro);
  - verifica in due passaggi (livello AAL2);
  - CAPTCHA con Cloudflare Turnstile;
  - invio email tramite Brevo (SMTP personalizzato) e modelli in italiano;
  - durata delle sessioni;
  - uso dei cookie con `@supabase/ssr` in Next.js 16 con Cache Components e `proxy.ts`.
- Configurare il progetto Supabase: indirizzi di ritorno (gecoitalia.it, admin.gecoitalia.it, localhost), mittente
  Brevo, modelli email, Google, Turnstile.

**1. Ambiente locale e test (1-2 giorni)**

- Supabase in locale con Docker per `npm run dev` e per gli e2e (database `geco_e2e` equivalente).
- Le migrazioni Drizzle girano sul PostgreSQL di Supabase; `db-reset` azzera anche gli utenti di Supabase; il seed crea
  gli account di esempio con l'API di amministrazione di Supabase.

**2. Collegamento degli utenti (1 giorno)**

- `users.id` = id dell'utente Supabase. La riga in `users` (nome, ruolo) nasce alla registrazione.
- `password_hash`, `email_verified_at`, `sessions` e `auth_tokens` restano solo come storico, come già fatto per i token.

**3. Accesso, registrazione, recupero e conferma (2 giorni)**

- Le azioni di `src/app/accedi` usano Supabase al posto del nostro codice. Le pagine restano uguali.
- Restano: registro attività degli accessi, avviso al team per gli account bloccati, Turnstile, messaggi in italiano.

**4. Sessione nell'app (1-2 giorni)**

- `getSessionUser`, `requireUser`, `requireAdmin`, `requirePartner` leggono l'utente da Supabase.
- Separazione clienti/aziende (D1).
- Rinnovo dei cookie nel `proxy.ts`.
- Gestionale sul suo dominio (admin.gecoitalia.it) con il suo accesso.

**5. Accesso con Google (1 giorno)**

- Google gestito da Supabase, mantenendo le protezioni attuali: collegamento automatico solo per Gmail e Workspace,
  account mai confermato resettato.

**6. Verifica in due passaggi (1-2 giorni)**

- Pagina per attivarla (QR code da scansionare con l'app) e codice chiesto all'accesso.
- `requireAdmin` (e il titolare, secondo D2) richiede il secondo passaggio.
- Codici di riserva o procedura con l'assistenza per chi perde il telefono.

**7. Account e privacy (1 giorno)**

- La cancellazione dell'account cancella anche l'utente Supabase.
- L'export dei dati, il consenso marketing e la cancellazione automatica restano come sono.

**8. Pulizia (½ giorno)**

- Tolto il codice non più usato: `oauth.ts`, link via email, gestione delle sessioni nostra.
- Aggiornati `CLAUDE.md`, `DEPLOY.md` (nuove variabili d'ambiente) e privacy: Supabase è già elencato tra i
  fornitori, niente fornitori nuovi.

**9. Verifica (2 giorni)**

- Tutti i test (unitari, e2e completi) aggiornati e verdi.
- Nuova revisione di sicurezza della sola parte accessi (agenti Claude e Codex in sola lettura).
- Kali rapido sul server di prova.

**10. Messa online (½ giorno)**

- Variabili su Vercel: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
- Configurazione del progetto di produzione, utenti di prova ricreati, controllo finale.

**Totale: circa 12-15 giorni di lavoro.**

## Rischi e come li gestiamo

| Rischio | Come lo gestiamo |
|---|---|
| Un buco nei permessi durante il cambio | I permessi non si toccano (solo l'origine dell'utente); test e revisione di sicurezza dedicata alla fine |
| Comportamenti di Supabase diversi da quelli attuali (collegamento Google, account non confermati) | Fase 0: verifica sulla documentazione ufficiale e test specifici per ogni caso già coperto oggi |
| Cache Components e cookie di Supabase | Verifica in fase 0 e prova in fase 4 prima di andare avanti |
| Sviluppo locale più pesante (Docker) | Script pronti (`npm run dev` avvia tutto), come oggi con il database integrato |
| Restare bloccati su Supabase | Basso: Supabase Auth è open source e i dati restano nel vostro database |

## Costi

Nessun costo in più rispetto al piano Pro di Supabase già previsto prima del lancio (25 $/mese, include 100.000 utenti
attivi al mese). Da verificare in fase 0 quali funzioni (es. controllo delle password rubate) richiedono il Pro.

## Cosa serve da voi

- Le risposte alle decisioni D1–D5.
- L'upgrade a Supabase Pro quando vorrete (serve al più tardi in fase 10).
- Accesso al pannello Supabase per le impostazioni che non si fanno da codice (o le facciamo insieme).
