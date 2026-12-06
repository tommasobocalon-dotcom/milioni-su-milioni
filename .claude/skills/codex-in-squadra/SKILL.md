---
name: codex-in-squadra
description: Usa quando l'utente vuole far lavorare Codex insieme a Claude su un progetto di codice: divide i compiti, isola Codex in un ramo suo e unisce il lavoro senza sovrapposizioni.
---

# Claude + Codex in squadra, senza sovrapporsi

Obiettivo: usare Codex (OpenAI Codex CLI, con l'abbonamento ChatGPT dell'utente) come secondo sviluppatore e come revisore, senza che Claude e Codex modifichino mai gli stessi file nello stesso momento.

## Ruoli

- **Claude = capo progetto.** Capisce la richiesta, divide il lavoro, assegna i compiti, controlla il lavoro di Codex, fa girare i test e unisce tutto. È l'unico che modifica il ramo principale.
- **Codex = collaboratore.** Fa compiti ben delimitati in una cartella e un ramo suoi (git worktree), oppure fa revisioni in sola lettura.

## Le 6 regole anti-sovrapposizione (sempre valide)

1. **Un file, un proprietario.** Prima di delegare, Claude scrive l'elenco esatto di file/cartelle che Codex può modificare. Finché il compito di Codex è aperto, Claude non tocca quei file. Codex non tocca nient'altro.
2. **Spazi separati.** Codex lavora sempre in un git worktree su un ramo `codex/<id>`, mai nella cartella dove lavora Claude.
3. **Revisioni solo in lettura.** Quando Codex rivede il codice usa `--sandbox read-only`: legge e segnala, non modifica.
4. **Compiti paralleli solo con file disgiunti.** Più compiti Codex in contemporanea solo se i loro elenchi di file non si toccano, ognuno nel suo worktree. Massimo 2-3 alla volta.
5. **Unisce solo Claude.** Il lavoro di Codex entra nel ramo principale solo dopo che Claude ha letto il diff, fatto girare i test e avuto l'ok dell'utente.
6. **Registro condiviso.** Ogni compito è scritto in `.coordinamento/PIANO.md` con proprietario, file assegnati e stato.

Mai usare `--sandbox danger-full-access` o `--dangerously-bypass-approvals-and-sandbox`.
In questo progetto: non copiare i file `.env*` nel worktree di Codex senza l'ok esplicito dell'utente (Codex invia ciò che legge ai server di OpenAI).

## 0. Controlli iniziali

```bash
codex --version                 # Codex CLI installato?
git rev-parse --show-toplevel   # siamo in un repository git?
git status --porcelain          # ci sono modifiche non salvate?
```

- Se `codex` manca: proponi `npm i -g @openai/codex` (o lo script `.coordinamento/setup-codex.sh`), poi l'utente fa `codex login` da solo. Non fare tu il login.
- Se non è un repository git: chiedi all'utente se fare `git init` e un primo commit. Senza git non si può isolare Codex.
- Se ci sono modifiche non salvate: il worktree di Codex parte dall'ultimo commit e non le vedrebbe. Chiedi all'utente se fare un commit prima di delegare.

Prepara il registro (fuori dai commit):

```bash
REPO=$(git rev-parse --show-toplevel)
mkdir -p "$REPO/.coordinamento"
EXCL="$(git -C "$REPO" rev-parse --git-common-dir)/info/exclude"
grep -qx '.coordinamento/' "$EXCL" 2>/dev/null || echo '.coordinamento/' >> "$EXCL"
```

`.coordinamento/PIANO.md`:

```markdown
# Piano di lavoro Claude + Codex
| ID | Compito | Chi | File assegnati | Ramo / cartella | Stato |
|----|---------|-----|----------------|-----------------|-------|
| c1 | Test per il modulo fatture | Codex | tests/fatture/** | codex/c1 → ../progetto-codex-c1 | in corso |
| k1 | Nuova schermata fatture | Claude | src/ui/fatture/** | principale | in corso |
```

## 1. Dividere il lavoro

Dai a Codex compiti autonomi e con confini chiari: un modulo isolato, i test di una parte, uno script, un bug circoscritto, una conversione ripetitiva.
Tieni per Claude: architettura, modifiche che toccano molti file, file di configurazione condivisi (package.json, lockfile, config di build, rotte principali) e tutto ciò che è ambiguo.

Prima di partire, mostra all'utente in 3-5 righe chi fa cosa e su quali file.

## 2. Delegare un compito a Codex

```bash
REPO=$(git rev-parse --show-toplevel)
NOME=$(basename "$REPO")
ID=c1-test-fatture                                 # breve e unico
WT="$(dirname "$REPO")/$NOME-codex-$ID"
git -C "$REPO" worktree add "$WT" -b "codex/$ID"
```

Se il progetto ha dipendenze (es. `node_modules`, ambiente Python), installale nel worktree **prima** di lanciare Codex (es. `npm install` dentro `$WT`): di solito il sandbox di Codex non ha accesso alla rete.

Lancia Codex con un prompt preciso:

```bash
codex exec --cd "$WT" --sandbox workspace-write \
  -o "$REPO/.coordinamento/codex-$ID.md" \
  "OBIETTIVO: <cosa deve fare, in modo concreto>.
FILE CHE PUOI MODIFICARE O CREARE: <elenco esatto>.
NON TOCCARE nessun altro file, in particolare: <file condivisi>.
COMPLETATO QUANDO: <criterio verificabile, es. i test X passano>.
Non fare commit. Alla fine scrivi un riepilogo: file modificati, cosa hai fatto, cosa resta in sospeso."
```

- Per compiti lunghi lancialo in background e intanto lavora solo sui file che NON sono assegnati a Codex.
- Aggiorna `PIANO.md` (stato: in corso).

## 3. Controllare e unire il lavoro di Codex

1. Leggi `.coordinamento/codex-$ID.md`.
2. Verifica che abbia toccato solo i file permessi:
   ```bash
   git -C "$WT" status --porcelain
   git -C "$WT" diff
   ```
   Se ha modificato file fuori elenco, annulla quelle modifiche nel suo worktree (`git -C "$WT" checkout -- <file>`; elimina i file nuovi non richiesti) e segnalalo all'utente.
3. Leggi il diff con attenzione e fai girare i test nel worktree.
4. Se serve una correzione, rilancia `codex exec --cd "$WT" ...` con un prompt che spiega cosa sistemare. `codex exec resume --last "..."` va bene solo se c'è un unico compito Codex attivo.
5. Mostra all'utente un riepilogo del diff e chiedi l'ok prima di unire.
6. Unisci:
   ```bash
   git -C "$WT" add -A && git -C "$WT" commit -m "codex: <descrizione>"
   git -C "$REPO" merge --no-ff "codex/$ID"
   ```
   Un conflitto qui vuol dire che una regola è stata violata: risolvilo tu e dillo all'utente.
7. Pulisci e aggiorna il registro:
   ```bash
   git -C "$REPO" worktree remove "$WT"
   git -C "$REPO" branch -d "codex/$ID"
   ```
   `PIANO.md` → stato: fatto.

## 4. Revisione / secondo parere (sola lettura)

Dalla cartella del progetto:

```bash
codex exec --cd "$REPO" --sandbox read-only \
  -o "$REPO/.coordinamento/revisione-$(date +%Y%m%d-%H%M).md" \
  "Rivedi le modifiche non ancora committate (usa git diff) oppure: <file/ramo da rivedere>.
Cerca bug, casi limite, problemi di sicurezza e di prestazioni. Non modificare nessun file.
Rispondi con un elenco: file:riga, gravità (alta/media/bassa), problema, correzione suggerita."
```

Poi valuta ogni segnalazione: verificala nel codice, non applicarla alla cieca. Di' all'utente quali accetti e quali scarti, con un motivo in una riga. Le correzioni le applica Claude, perché quei file sono suoi.

## 5. A fine lavoro

Riepiloga all'utente in poche righe: cosa ha fatto Claude, cosa ha fatto Codex, cosa è stato unito, eventuali punti aperti. Ricorda che l'uso di Codex conta sui limiti del suo piano ChatGPT.
