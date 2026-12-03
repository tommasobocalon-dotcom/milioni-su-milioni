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
export function MfaForm({ mode, target }: { mode: "enroll" | "verify"; target: "admin" | "partner" }) {
  const [setup, setSetup] = useState<{ factorId: string; qr: string; secret: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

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
          Ti serve un&apos;app per i codici sul telefono, per esempio Google Authenticator o Microsoft Authenticator. A ogni accesso, dopo la
          password, ti chiederemo il codice di 6 cifre che vedi nell&apos;app.
        </p>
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
          <li>Apri l&apos;app dei codici sul telefono e aggiungi un account.</li>
          <li className="flex flex-col gap-2">
            Inquadra questo QR code:
            {/* eslint-disable-next-line @next/next/no-img-element -- immagine SVG generata da Supabase (data URL), non una foto */}
            <img src={setup.qr} alt="QR code per l'app dei codici" width={180} height={180} className="rounded-md border border-line bg-white p-2" />
            <span className="text-body-s text-ink-2">
              Non riesci a inquadrarlo? Scrivi questa chiave nell&apos;app: <code className="break-all font-semibold text-ink">{setup.secret}</code>
            </span>
          </li>
          <li>Scrivi qui sotto il codice di 6 cifre che compare nell&apos;app.</li>
        </ol>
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
