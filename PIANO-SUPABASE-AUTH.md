# Piano: passaggio a Supabase Auth

Stato: **approvato il 2 dicembre 2026** con i consigli su D1–D5 (D1: i due accessi clienti e aziende restano separati).
Fase 0 e fase 1 fatte (2/12/2026: Supabase in locale per sviluppo e test, 43 migrazioni e dati di esempio senza modifiche, test unitari ed e2e verdi).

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
