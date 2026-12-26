"use client";

import { useState } from "react";
import { HERO_SEARCH_ID } from "@/lib/data/home-content";
import { cn } from "@/lib/utils";

type Field = "q" | "dove";

/**
 * Ricerca della hero: "cosa ti serve" è obbligatorio, il comune no (si può scrivere anche nella frase,
 * "rifare il bagno a Mestre", e /cerca lo trova). Senza JavaScript basta `required` del browser; con JavaScript
 * il fumetto del browser è sostituito da "Campo obbligatorio" sotto il campo.
 * La datalist dei comuni arriva come children dal componente server.
 */
export function HeroSearchForm({ children }: { children: React.ReactNode }) {
  const [missing, setMissing] = useState<Partial<Record<Field, boolean>>>({});

  function onInvalid(e: React.FormEvent<HTMLInputElement>) {
    e.preventDefault();
    const input = e.currentTarget;
    setMissing((m) => ({ ...m, [input.name]: true }));
    // L'evento arriva per ogni campo non valido: il fuoco va solo al primo.
    if (input.form?.querySelector(":invalid") === input) input.focus();
  }

  function onInput(e: React.FormEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    if (missing[input.name as Field] && input.value.trim()) setMissing((m) => ({ ...m, [input.name]: false }));
  }

  const fieldProps = (name: Field) => ({
    name,
    required: name === "q",
    pattern: name === "q" ? ".*\\S.*" : undefined,
    onInvalid,
    onInput,
    "aria-invalid": missing[name] || undefined,
    "aria-describedby": missing[name] ? `hero-${name}-errore` : undefined,
  });

  return (
    <form
      id={HERO_SEARCH_ID}
      action="/cerca"
      method="get"
      role="search"
      aria-label="Cerca un professionista o un'agenzia"
      className="hero-rise mx-auto grid w-full max-w-[max(1110px,58vw)] gap-x-6 gap-y-5 [animation-delay:160ms] sm:grid-cols-[1.5fr_1fr_auto] sm:items-start md:gap-x-10"
    >
      <div>
        <label className={FIELD}>
          <span className="text-body-s font-medium md:text-[max(1rem,0.83vw)]">Di cosa hai bisogno?</span>
          <input {...fieldProps("q")} placeholder="Rifare il bagno, vendere casa" autoComplete="off" className={cn(INPUT, missing.q && INVALID)} />
        </label>
        {missing.q && <FieldError id="hero-q-errore" />}
      </div>
      <div>
        <label className={FIELD}>
          <span className="text-body-s font-medium md:text-[max(1rem,0.83vw)]">In quale comune?</span>
          <input
            {...fieldProps("dove")}
            list="comuni-veneto"
            placeholder="Treviso"
            autoComplete="off"
            className={cn(INPUT, missing.dove && INVALID)}
          />
        </label>
        {missing.dove && <FieldError id="hero-dove-errore" />}
      </div>
      <button
        type="submit"
        className="inline-flex h-12 items-center justify-center rounded-full bg-page px-10 text-body font-bold sm:px-8 md:px-[max(2.5rem,2.1vw)] text-brand transition-[background-color,transform] duration-150 hover:bg-brand-soft focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white active:scale-[0.98] sm:mt-2 sm:h-[max(62px,3.2vw)] md:text-[max(1.125rem,0.94vw)]"
      >
        Cerca
      </button>
      {children}
    </form>
  );
}

const FIELD = "flex flex-col gap-1";
// Solo la riga sotto, come nella bozza del cliente: si fa più spessa quando il campo è attivo.
const INPUT =
  "h-[max(2.75rem,2.3vw)] w-full min-w-0 border-b border-white/80 bg-transparent text-body text-on-brand placeholder:text-white/85 focus:border-white focus:shadow-[0_2px_0_0_#fff] focus:outline-none md:text-[max(1.3125rem,1.1vw)] [&::-webkit-calendar-picker-indicator]:invert";
const INVALID = "border-rosso-100 shadow-[0_2px_0_0_var(--color-rosso-100)]";

function FieldError({ id }: { id: string }) {
  return (
    <p id={id} className="mt-2 text-body-s font-semibold text-rosso-100">
      Campo obbligatorio
    </p>
  );
}
