# Adempimenti privacy (GDPR)

Documento interno, 3 dicembre 2026. Confronta la scheda del commercialista ("gestione di una banca dati presso un server")
con quello che il sito fa già e con quello che resta da fare a mano. Da far validare a un legale o a un DPO prima del
lancio, come dice la nota della scheda stessa.

## Il nostro ruolo

- **GecoItalia è titolare del trattamento** dei dati di clienti, aziende e visitatori: decide finalità e mezzi. Ha quindi
  tutti gli obblighi del titolare: informativa (`/privacy`), consensi (marketing, cookie), registro dei trattamenti,
  gestione delle violazioni.
- **I fornitori sono responsabili del trattamento (art. 28)**: Supabase, Vercel, Brevo, Cloudflare, Sentry, GitHub,
  iubenda. Gli obblighi della scheda "lato server" (sicurezza dei data center, avviso di violazione al titolare,
  cancellazione a fine contratto, sub-responsabili) li assumono loro con il **DPA** che si accetta nel loro pannello.
- **Le aziende che ricevono una richiesta sono titolari autonomi** di quei dati (scritto nell'informativa). Il sito non
  tratta dati "per conto" delle aziende, quindi non serve una nomina a responsabile verso di loro.
- **Stripe** è in parte titolare autonomo (antifrode, antiriciclaggio). **Il commercialista** riceve i dati per le
  fatture: va nominato responsabile (lettera di nomina) oppure trattato come titolare autonomo, da decidere con lui.

## Punto per punto

| Punto della scheda | Stato | Dove / cosa fare |
|---|---|---|
| Nomina a responsabile (art. 28), DPA | Da fare | Accettare o scaricare il DPA di Supabase, Vercel, Brevo, Cloudflare, Sentry, GitHub, iubenda; nomina del commercialista |
| Titolare: informativa e consensi | Fatto | `/privacy`, `/termini`, banner cookie, consenso marketing nel modulo |
| Sub-responsabili | Coperto dai DPA | Ogni fornitore elenca i suoi sub-responsabili nel DPA |
| Autenticazione forte, accessi limitati | In parte | Gestionale: verifica in due passaggi obbligatoria. **Da fare:** 2FA sugli account Vercel (oggi spenta), Supabase, GitHub, Brevo, Stripe, Google Cloud, Cloudflare, Sentry, iubenda |
| Cifratura in transito e a riposo | Fatto, da completare | HTTPS ovunque; dischi cifrati da Supabase; backup cifrati AES-256. **Da fare:** `DATABASE_CA_CERT` su Vercel e "SSL obbligatorio" su Supabase (DEPLOY.md) |
| Log degli amministratori di sistema | In parte | Le operazioni nel gestionale vanno in `audit_logs`. Gli accessi diretti a database e pannelli li registrano i fornitori (log di Supabase e Vercel); log inalterabili per almeno 6 mesi solo con piani a pagamento |
| Backup e disaster recovery | Fatto | Backup notturno con prova di ripristino (`.github/workflows/backup.yml`), 90 giorni; ripristino in DEPLOY.md |
| Registro dei trattamenti (art. 30) | Bozza qui sotto | Da completare con i dati del titolare e far firmare |
| Dati nello SEE, trasferimenti extra-UE | Fatto | Database a Francoforte; fornitori USA con Data Privacy Framework o clausole standard (informativa). **Da verificare:** regione UE su Supabase, Vercel e Sentry |
| Data breach (art. 33) | Procedura qui sotto | Nell'informativa dal 3/12/2026 |
| Riservatezza e formazione del personale | Da fare | Chi accede a gestionale o pannelli firma un impegno di riservatezza e legge la procedura qui sotto |
| Supporto ai diritti (accesso, rettifica, cancellazione, portabilità) | Fatto | Area cliente: scarica i dati in JSON, elimina l'account, togli il consenso; aziende: profilo modificabile; resto via info@gecoitalia.it entro un mese |
| Cancellazione o restituzione a fine rapporto | Fatto, a richiesta | Aziende: a fine rapporto la scheda esce dal sito; su richiesta si cancellano i dati o se ne dà una copia (informativa). Fatture: 10 anni |

Restano dall'1/12/2026 anche: titolare vero in `LEGAL_OWNER` (oggi segnaposto), iubenda Advanced, durata del consenso
cookie a 180 giorni nel pannello di iubenda.

## Registro delle attività di trattamento (bozza, art. 30)

Titolare: _(da completare: nome, codice fiscale o partita IVA, indirizzo)_, info@gecoitalia.it. DPO: non nominato.

| Trattamento | Interessati | Dati | Finalità e base giuridica | Destinatari | Conservazione |
|---|---|---|---|---|---|
| Richieste di contatto | Clienti | Nome, email, telefono, comune, descrizione del lavoro, risposte | Mettere in contatto con l'azienda scelta (contratto, art. 6.1.b) | Azienda scelta (titolare autonomo), fornitori tecnici | 24 mesi, poi anonimizzate |
| Account dei clienti | Clienti | Nome, email, password (cifrata da Supabase), accesso con Google | Gestione dell'account (contratto) | Supabase, Google se scelto | Fino all'eliminazione |
| Aziende e abbonamenti | Titolari, referenti | Dati della scheda, dati di fatturazione, pagamenti | Servizio e fatturazione (contratto, obbligo di legge) | Stripe, commercialista, visitatori (dati pubblici della scheda) | Durata del rapporto; fatture 10 anni |
| Email "Com'è andata?" | Clienti | Email, esito | Verifica del servizio (legittimo interesse) | Brevo | Con la richiesta; chi si oppone resta escluso |
| Comunicazioni promozionali | Clienti che consentono | Email | Marketing (consenso) | Brevo | Fino alla revoca |
| Assistenza | Clienti, aziende | Nome, email, messaggi | Rispondere alle richieste (contratto, legittimo interesse) | Brevo | 24 mesi dalla chiusura (10 anni se contestazione) |
| Sicurezza | Tutti i visitatori | IP, accessi, tentativi falliti, errori tecnici | Sicurezza del sito (legittimo interesse) | Cloudflare, Sentry, Vercel | 6 mesi |
| Statistiche delle schede | Visitatori | Impronta del visitatore con sale giornaliero | Statistiche per le aziende (legittimo interesse) | Nessuno | Sale cancellato il giorno dopo |
| Cookie di misurazione delle pubblicità | Visitatori che accettano | Identificativi dei cookie | Misurare le pubblicità (consenso) | Google, Meta | Durata dei cookie |

Misure di sicurezza: quelle della tabella sopra (cifratura, verifica in due passaggi, RLS sui dati delle aziende,
backup cifrati, registro delle operazioni, limiti di accesso per IP).

## Procedura in caso di violazione dei dati (data breach)

1. **Chi se ne accorge** (allarme di Sentry o del team, avviso di un fornitore, segnalazione esterna) avvisa subito il
   titolare a info@gecoitalia.it e annota data e ora: da lì partono le 72 ore.
2. **Contenere**: cambiare le chiavi esposte (Supabase, Vercel, Stripe, Brevo), chiudere le sessioni, sospendere
   l'account o la funzione coinvolta, ripristinare dal backup se servono dati persi.
3. **Valutare** entro 24 ore: quali dati, quante persone, che rischio corrono.
4. **Notificare al Garante entro 72 ore** (modulo online su garanteprivacy.it), salvo che il rischio sia improbabile.
   Con un rischio elevato, **avvisare anche le persone coinvolte** via email, in modo semplice.
5. **Registrare** ogni violazione, anche quelle non notificate, nel registro qui sotto (art. 33.5): cosa è successo,
   conseguenze, cosa si è fatto.

Registro delle violazioni: nessuna violazione al 3/12/2026.

| Data | Cosa è successo | Dati e persone coinvolte | Misure prese | Notificata al Garante | Persone avvisate |
|---|---|---|---|---|---|
| | | | | | |
