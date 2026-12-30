"use client";

import { useEffect, useRef, useState } from "react";
import {
  BadgeCheck,
  Check,
  Clock,
  MapPin,
  Search,
  SlidersHorizontal,
  Wrench,
} from "lucide-react";
import { useReducedMotion } from "@/lib/hooks/use-reduced-motion";
import { TIMINGS } from "@/lib/leads/options";
import { cn } from "@/lib/utils";

const STEPS = [
  {
    title: "Descrivi il lavoro",
    text: "Scrivi con parole tue cosa ti serve e dove. «Rifare il bagno a Mestre» basta per partire.",
  },
  {
    title: "Confronta chi lavora in zona",
    text: "Prezzi indicativi, zone servite, tempi di risposta e lavori già svolti.",
  },
  {
    title: "Richiedi un contatto",
    text: "Crei il tuo account gratis e compili un modulo guidato in pochi passi: niente richieste false.",
  },
  {
    title: "Vieni richiamato",
    text: "Il professionista ti chiama nella fascia oraria che hai scelto. Se non può, ti proponiamo altri della tua zona.",
  },
];

const STEP_MS = 6000;

/**
 * "Come funziona" sul modello di Thumbtack: i passi a sinistra (elenco ordinato, CLAUDE.md), a destra un computer
 * che mostra la schermata del passo. Avanza da solo finché nessuno tocca, si ferma fuori schermo
 * e con "riduci movimento". Il computer è un'illustrazione: per i lettori di schermo contano i passi.
 */
export function HowItWorks() {
  const [active, setActive] = useState(0);
  // Avanza da solo finché nessuno sceglie un passo.
  const [auto, setAuto] = useState(true);
  const reduced = useReducedMotion();
  const [visible, setVisible] = useState(false);
  const [hover, setHover] = useState(false);
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), {
      threshold: 0.35,
    });
    if (root.current) io.observe(root.current);
    return () => io.disconnect();
  }, []);

  const running = auto && !reduced && visible && !hover;
  useEffect(() => {
    if (!running) return;
    const id = window.setTimeout(
      () => setActive((a) => (a + 1) % STEPS.length),
      STEP_MS,
    );
    return () => window.clearTimeout(id);
  }, [running, active]);

  return (
    <section ref={root} aria-labelledby="come-funziona" className="bg-surface">
      <div className="container-page py-28 md:py-36">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-20">
          <div className="flex flex-col gap-8">
            <div data-reveal className="flex flex-col gap-3">
              <h2
                id="come-funziona"
                className="font-display text-[2.25rem] leading-[1.08] tracking-[-0.02em] md:text-display-l"
              >
                Come funziona
              </h2>
              <p className="max-w-md text-body-l text-neutro-700">
                Dalla ricerca alla telefonata, in quattro passi.
              </p>
            </div>
            <ol
              data-reveal
              className="flex flex-col gap-2"
              onMouseEnter={() => setHover(true)}
              onMouseLeave={() => setHover(false)}
            >
              {STEPS.map((s, i) => {
                const on = i === active;
                return (
                  <li key={s.title}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        setActive(i);
                        setAuto(false);
                      }}
                      className={cn(
                        "relative flex w-full gap-4 overflow-hidden rounded-lg p-5 text-left transition-[background-color,box-shadow] duration-200",
                        on
                          ? "bg-page ring-1 ring-line-strong"
                          : "hover:bg-page",
                      )}
                    >
                      <span
                        aria-hidden
                        className={cn(
                          "inline-flex size-8 shrink-0 items-center justify-center rounded-full text-body-s font-bold transition-colors duration-200",
                          on
                            ? "bg-primary text-on-brand"
                            : "bg-subtle text-primary",
                        )}
                      >
                        {i + 1}
                      </span>
                      <span className="flex flex-col gap-1">
                        <span
                          className={cn(
                            "text-h4 font-semibold transition-colors md:text-h3",
                            on ? "text-ink" : "text-ink-2",
                          )}
                        >
                          {s.title}
                        </span>
                        <span
                          className={cn(
                            "text-body transition-colors",
                            on ? "text-ink" : "text-ink-2",
                          )}
                        >
                          {s.text}
                        </span>
                      </span>
                      {on && running && (
                        <span
                          aria-hidden
                          className="absolute inset-x-5 bottom-0 h-0.5 overflow-hidden rounded-full bg-subtle"
                        >
                          <span
                            key={active}
                            className="block h-full origin-left animate-[step-progress_linear_forwards] bg-primary"
                            style={{ animationDuration: `${STEP_MS}ms` }}
                          />
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>

          <div
            data-reveal
            className="relative flex items-center justify-center rounded-xl sage-wash px-3 py-12 sm:px-6 md:py-16 lg:self-stretch"
          >
            <Laptop active={active} />
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * MacBook disegnato in HTML con le schermate vere del sito, senza nomi, voti o prezzi inventati.
 * È disegnato a misura fissa (460x282) e ridimensionato in blocco sulla larghezza del riquadro:
 * tan(atan2()) trasforma il rapporto fra due lunghezze in un numero per `scale`. La larghezza passa da
 * `--laptop-w` (@property in globals.css) perché Safari sbaglia i cqw scritti direttamente dentro atan2().
 */
function Laptop({ active }: { active: number }) {
  const screens = [
    <ScreenSearch key="s" />,
    <ScreenCompare key="c" />,
    <ScreenRequest key="r" />,
    <ScreenDone key="d" />,
  ];
  return (
    <div
      aria-hidden
      data-ui
      className="@container relative aspect-[460/282] w-full max-w-[40rem] select-none"
    >
      <div className="absolute top-0 left-0 h-[282px] w-[460px] origin-top-left [--laptop-w:100cqw] [scale:tan(atan2(var(--laptop-w),460px))]">
        {/* Schermo */}
        <div className="relative mx-auto h-[270px] w-[412px] rounded-t-[16px] bg-neutro-900 p-[8px] pb-[10px]">
          <span className="absolute top-[7px] left-1/2 z-10 h-[9px] w-[52px] -translate-x-1/2 rounded-b-[5px] bg-neutro-900" />
          <div className="relative h-full overflow-hidden rounded-t-[9px] bg-page text-ink">
            <div className="flex h-[26px] items-center border-b border-line bg-surface px-3">
              <span className="flex gap-1">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="size-[7px] rounded-full bg-neutro-300" />
                ))}
              </span>
              <span className="ml-auto text-[10px] font-medium text-ink-2">
                gecoitalia.it
              </span>
            </div>
            {screens.map((screen, i) => (
              <div
                key={i}
                className={cn(
                  "absolute inset-x-0 top-[26px] bottom-0 flex flex-col px-5 pt-3 pb-3.5 transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]",
                  i === active
                    ? "translate-y-0 opacity-100"
                    : "pointer-events-none translate-y-4 opacity-0",
                )}
              >
                {screen}
              </div>
            ))}
          </div>
        </div>
        {/* Base in alluminio con l'incavo per aprirlo */}
        <div className="relative h-[12px] rounded-t-[2px] rounded-b-[10px] border-t border-neutro-200 bg-neutro-300">
          <span className="absolute top-0 left-1/2 h-[5px] w-[72px] -translate-x-1/2 rounded-b-[5px] bg-neutro-400" />
        </div>
      </div>
    </div>
  );
}

function ScreenTitle({ title }: { title: string }) {
  return <p className="font-display text-[18px] leading-tight">{title}</p>;
}

function ScreenSearch() {
  return (
    <>
      <ScreenTitle title="Di cosa hai bisogno?" />
      <div className="mt-2.5 flex items-center gap-2 rounded-lg bg-surface p-1.5 text-[12px] shadow-float">
        <span className="flex flex-1 items-center gap-1.5 rounded-md bg-page px-2.5 py-2">
          <Search className="size-3.5 shrink-0" />
          <span>
            Rifare il bagno
            <span className="phone-caret ml-px inline-block h-3 w-px translate-y-0.5 bg-ink" />{" "}
            {/* taste-skill-ignore: cursore del campo, dentro il computer data-ui */}
          </span>
        </span>
        <span className="flex items-center gap-1.5 whitespace-nowrap">
          <MapPin className="size-3.5 shrink-0 text-ink-2" /> Mestre (VE)
        </span>
        <span className="rounded-full bg-brand px-3.5 py-2 font-semibold text-on-brand">
          Cerca
        </span>
      </div>
      <ul className="mt-2.5 flex flex-col rounded-lg bg-surface text-[12px]">
        {[
          "Rifacimento bagno · Idraulici",
          "Imprese di ristrutturazioni",
          "Vasca con doccia",
        ].map((t, i) => (
          <li
            key={t}
            className={cn(
              "flex items-center gap-2 px-3 py-[3px] whitespace-nowrap",
              i > 0 && "border-t border-line",
            )}
          >
            {" "}
            {/* taste-skill-ignore: elenco del sito nel computer data-ui */}
            <Search className="size-3 shrink-0 text-ink-2" />
            {t}
          </li>
        ))}
      </ul>
      <div className="mt-auto flex gap-1.5 text-[11px] font-medium whitespace-nowrap text-brand">
        {["Certificato APE", "Valutazione casa", "Cappotto termico"].map(
          (t) => (
            <span key={t} className="rounded-full bg-subtle px-2.5 py-1">
              {t}
            </span>
          ),
        )}
      </div>
    </>
  );
}

function ScreenCompare() {
  return (
    <>
      <div className="flex items-center justify-between">
        <ScreenTitle title="Idraulici a Venezia" />
        <div className="flex gap-1.5 text-[10px] font-semibold whitespace-nowrap">
          <span className="inline-flex items-center gap-1 rounded-full bg-brand px-2.5 py-1 text-on-brand">
            <SlidersHorizontal className="size-3" /> Filtri
          </span>
          <span className="rounded-full bg-surface px-2.5 py-1">
            Verificati
          </span>
        </div>
      </div>
      <div className="mt-3 grid flex-1 grid-cols-2 gap-2.5">
        {[0, 1].map((i) => (
          <div
            key={i}
            className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-3"
          >
            <div className="flex items-center gap-2.5">
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand">
                <Wrench className="size-4" />
              </span>
              <span className="flex flex-1 flex-col gap-1.5">
                <span
                  className={cn(
                    "h-2.5 rounded-full bg-neutro-200",
                    i === 0 ? "w-20" : "w-16",
                  )}
                />
                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-primary">
                  <BadgeCheck className="size-3" /> Verificato
                </span>
              </span>
            </div>
            <span className="flex items-center gap-1.5 text-[10px] whitespace-nowrap text-ink-2">
              <Clock className="size-3" /> Tempo medio di risposta
            </span>
            <span className="self-start rounded-full bg-subtle px-2 py-0.5 text-[10px] font-medium whitespace-nowrap text-brand">
              Prezzi indicativi
            </span>
            <span className="mt-auto inline-flex h-8 items-center justify-center rounded-md bg-primary text-[11px] font-semibold text-on-brand">
              Richiedi contatto
            </span>
          </div>
        ))}
      </div>
    </>
  );
}

function ScreenRequest() {
  return (
    <>
      <p className="text-[10px] font-semibold text-ink-2">Passo 3 di 4</p>
      <span className="mt-1 mb-2.5 block h-1 shrink-0 rounded-full bg-subtle">
        <span className="block h-full w-3/4 rounded-full bg-primary" />
      </span>
      <ScreenTitle title="Quando vorresti iniziare?" />
      <ul className="mt-2.5 grid grid-cols-2 gap-2 text-[12px]">
        {TIMINGS.map((t, i) => (
          <li
            key={t}
            className={cn(
              "flex items-center gap-2 rounded-md border bg-surface px-3 py-2 whitespace-nowrap",
              i === 0 ? "border-primary bg-subtle" : "border-line",
            )}
          >
            <span
              className={cn(
                "inline-flex size-3.5 shrink-0 items-center justify-center rounded-full border",
                i === 0 ? "border-primary" : "border-neutro-300",
              )}
            >
              {i === 0 && <span className="size-2 rounded-full bg-primary" />}
            </span>
            {t}
          </li>
        ))}
      </ul>
      <div className="mt-auto flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-[11px] text-ink-2">
          <Check className="size-3.5 text-primary" /> Email confermata
        </span>
        <span className="rounded-full bg-brand px-6 py-2 text-[12px] font-semibold text-on-brand">
          Continua
        </span>
      </div>
    </>
  );
}

function ScreenDone() {
  return (
    <>
      <div className="flex flex-col items-center text-center">
        <span className="inline-flex size-10 items-center justify-center rounded-full bg-subtle text-primary">
          <Check className="size-5" strokeWidth={2.5} />
        </span>
        <p className="mt-1.5 font-display text-[18px] leading-tight">
          Richiesta inviata!
        </p>
        <p className="mt-1 text-[12px] text-ink-2">
          Ti richiameranno nella fascia che hai scelto:
        </p>
        <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-[12px] font-semibold">
          <Clock className="size-3.5" /> 14:00 – 18:00
        </span>
      </div>
      <div className="mt-auto flex flex-col items-center gap-0.5 rounded-lg bg-surface px-4 py-2.5 text-center">
        <p className="text-[12px] font-semibold">Non ti hanno chiamato?</p>
        <p className="text-[11px] text-ink-2">
          Ti proponiamo altri professionisti della tua zona
        </p>
      </div>
    </>
  );
}
