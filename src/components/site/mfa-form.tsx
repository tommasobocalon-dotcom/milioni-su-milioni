"use client";

import { useState, useTransition } from "react";
import { ArrowRight } from "lucide-react";
import { startMfaEnroll, verifyMfa } from "@/app/accedi/mfa-actions";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

/**
 * Verifica in due passaggi: `enroll` per attivarla (QR code da inquadrare con l'app, poi il primo codice), `verify`
 * per dare il codice all'accesso. `target`: gestionale o Area Partner, dove si va dopo.
 */
const APP_STORE = "https://apps.apple.com/it/app/google-authenticator/id388497605";
const PLAY_STORE = "https://play.google.com/store/apps/details?id=com.google.android.apps.authenticator2";
const link = "font-semibold text-primary underline underline-offset-2";

export function MfaForm({ mode, target }: { mode: "enroll" | "verify"; target: "admin" | "partner" }) {
  const [setup, setSetup] = useState<{ factorId: string; qr: string; secret: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [copied, setCopied] = useState(false);

  function begin() {
    setError(null);
    start(async () => {
      const res = await startMfaEnroll();
      if (res.ok) setSetup(res);
      else setError(res.error);
    });
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const code = String(new FormData(e.currentTarget).get("code") ?? "");
    start(async () => {
      // Se il codice è giusto l'azione porta avanti e non torna qui.
      const res = await verifyMfa(code, target, setup?.factorId);
      if (res && !res.ok) setError(res.error);
    });
  }

  const alert = error && (
    <p role="alert" className="rounded-md border border-error bg-error-soft px-3.5 py-2.5 text-body-s text-error">
      {error}
    </p>
  );

  if (mode === "enroll" && !setup) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-body">
          A ogni accesso, dopo la password, ti chiederemo un codice di 6 cifre che cambia ogni 30 secondi. Il codice lo genera un&apos;app
          gratuita sul telefono: ti consigliamo <strong>Google Authenticator</strong>.
        </p>
        <ol className="flex list-decimal flex-col gap-2 pl-5 text-body">
          <li>
            Scarica Google Authenticator sul telefono:{" "}
            <a href={APP_STORE} target="_blank" rel="noopener noreferrer" className={link}>
              App Store (iPhone)
            </a>{" "}
            o{" "}
            <a href={PLAY_STORE} target="_blank" rel="noopener noreferrer" className={link}>
              Google Play (Android)
            </a>
            .
          </li>
          <li>Torna qui e premi il pulsante: ti mostriamo un QR code da inquadrare con l&apos;app.</li>
        </ol>
        {alert}
        <Button type="button" onClick={begin} disabled={pending} className="self-start">
          {pending ? "Preparazione…" : "Attiva la verifica in due passaggi"} <ArrowRight aria-hidden />
        </Button>
      </div>
    );
  }

  return (
    <form method="post" onSubmit={submit} className="flex flex-col gap-4" noValidate>
      {setup && (
        <ol className="flex list-decimal flex-col gap-3 pl-5 text-body">
          <li>
            Apri <strong>Google Authenticator</strong> e tocca <strong>+</strong> (in basso a destra), poi <strong>Scansiona un codice QR</strong>.
            Inquadra il codice con l&apos;app, non con la fotocamera: sull&apos;iPhone la fotocamera aprirebbe l&apos;app Password.
          </li>
          <li className="space-y-2">
            <span className="block">Inquadra questo QR code:</span>
            {/* eslint-disable-next-line @next/next/no-img-element -- immagine SVG generata da Supabase (data URL), non una foto */}
            <img src={setup.qr} alt="QR code per l'app dei codici" width={180} height={180} className="block rounded-md border border-line bg-white p-2" />
            <span className="block text-body-s text-ink-2">
              Sei sul telefono e non puoi inquadrarlo? Copia la chiave, poi in Google Authenticator tocca <strong>+</strong> e{" "}
              <strong>Inserisci una chiave di configurazione</strong>: come nome scrivi GecoItalia, incolla la chiave e scegli{" "}
              <strong>Basato sull&apos;ora</strong>.
            </span>
            <span className="flex flex-wrap items-center gap-2 text-body-s">
              <code className="break-all font-semibold text-ink">{setup.secret}</code>
              <Button
                type="button"
                variant="secondary"
                size="s"
                onClick={() => navigator.clipboard?.writeText(setup.secret).then(() => setCopied(true), () => {})}
              >
                {copied ? "Copiata" : "Copia la chiave"}
              </Button>
            </span>
          </li>
          <li>Nell&apos;app compare la voce GecoItalia con un codice di 6 cifre: scrivilo qui sotto prima che cambi.</li>
        </ol>
      )}
      {!setup && (
        <p className="text-body">Apri Google Authenticator (o l&apos;app che hai usato per attivarla) e scrivi il codice di 6 cifre della voce GecoItalia.</p>
      )}
      <Field label="Codice dall'app" htmlFor="code" required>
        <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required autoFocus />
      </Field>
      {alert}
      <Button type="submit" disabled={pending}>
        {pending ? "Verifica…" : setup ? "Attiva e continua" : "Entra"} <ArrowRight aria-hidden />
      </Button>
    </form>
  );
}
