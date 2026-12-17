"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ImagePlus, Plus, X } from "lucide-react";
import { addPortfolioItem, type ActionState } from "@/app/area-partner/actions";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { PROJECT_PHOTOS, projectPhotosError } from "@/lib/domain/extras";
import { cn } from "@/lib/utils";
import { PROPERTY_CONTRACTS } from "@/lib/domain/property-contract";

/**
 * Foto ridotte nel browser (lato lungo 1600 px, JPEG): 8 foto stanno nel limite di una richiesta su Vercel.
 * Se il browser non sa leggerla resta com'è e il server dice cosa non va.
 */
async function shrink(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
  return blob ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
}

type Photo = { file: File; url: string; focus: string };

/** Nuovo elemento del portfolio: immobile per le agenzie, lavoro svolto per gli altri. */
export function PortfolioForm({
  isAgency,
  places,
  defaultPlaceId,
  canVideo,
  limitNote,
}: {
  isAgency: boolean;
  places: { id: number; label: string }[];
  /** Comune della sede, già scelto: quasi sempre è lì. */
  defaultPlaceId: number | null;
  /** Video YouTube o Vimeo: solo piano Premium. */
  canVideo: boolean;
  /** Es. "3 di 5 progetti del piano Base". */
  limitNote: string | null;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addPortfolioItem, {});
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  /**
   * Foto scelte, nell'ordine in cui verranno pubblicate (la prima è la principale), ciascuna col punto da tenere al
   * centro nei riquadri (17/12/2026). Si aggiungono anche in più volte; con un errore del server restano scelte.
   */
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [selected, setSelected] = useState(0);
  const form = useRef<HTMLFormElement>(null);
  const [doneFor, setDoneFor] = useState<ActionState>(state);
  if (state.ok && doneFor !== state) {
    // Pubblicato: modulo e foto si svuotano.
    setDoneFor(state);
    setPhotos([]);
    setSelected(0);
  }
  useEffect(() => {
    if (state.ok) form.current?.reset();
  }, [state]);

  /** Aggiunge foto alla scelta, oppure (`replace`) la sostituisce tutta. Oltre il massimo l'aggiunta non passa. */
  function pickPhotos(files: File[], replace: boolean) {
    if (!files.length) return;
    const kept = replace ? [] : photos;
    const error = projectPhotosError(kept.length + files.length);
    if (!replace && kept.length + files.length > PROJECT_PHOTOS.max) return setPhotoError(error);
    setPhotoError(kept.length + files.length > PROJECT_PHOTOS.max ? error : null);
    if (replace) for (const p of photos) URL.revokeObjectURL(p.url);
    setSelected(kept.length);
    setPhotos([...kept, ...files.map((file) => ({ file, url: URL.createObjectURL(file), focus: "50% 50%" }))]);
  }
  function removePhoto(i: number) {
    URL.revokeObjectURL(photos[i].url);
    setPhotos(photos.filter((_, j) => j !== i));
    setSelected((s) => (s >= i && s > 0 ? s - 1 : s));
  }
  function makeMain(i: number) {
    setPhotos([photos[i], ...photos.filter((_, j) => j !== i)]);
    setSelected(0);
  }
  function setFocus(i: number, focus: string) {
    setPhotos(photos.map((p, j) => (j === i ? { ...p, focus } : p)));
  }
  const current = photos[selected];

  return (
    <form ref={form} onSubmit={(e) => {
        // Invio manuale: con action={...} React svuota il modulo anche quando il server risponde con un errore.
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const error = projectPhotosError(photos.length);
        setPhotoError(error);
        if (error) return;
        setPreparing(true);
        Promise.all(photos.map((p) => shrink(p.file)))
          .then((small) => {
            data.delete("photos");
            small.forEach((f, i) => {
              data.append("photos", f);
              data.append("photoFocus", photos[i].focus);
            });
            startTransition(() => action(data));
          })
          .finally(() => setPreparing(false));
      }} className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-h3 font-semibold">{isAgency ? "Aggiungi un immobile" : "Aggiungi un lavoro"}</h2>
        {limitNote && <p className="text-body-s text-ink-2">{limitNote}</p>}
      </div>
      <Field label="Titolo" htmlFor="pf-title" required>
        <Input id="pf-title" name="title" required maxLength={120} placeholder={isAgency ? "Trilocale con terrazzo" : "Rifacimento bagno completo"} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Comune" htmlFor="pf-place">
          <Select id="pf-place" name="municipalityId" defaultValue={defaultPlaceId ?? ""}>
            <option value="">—</option>
            {places.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <fieldset className="flex flex-col gap-3">
        <legend className="text-body-s font-semibold">
          Foto <span className="text-error">*</span>
        </legend>
        <p className="text-caption text-ink-2">
          Da {PROJECT_PHOTOS.min} a {PROJECT_PHOTOS.max} foto, JPG, PNG o WebP. La prima è la principale. Nei riquadri le foto vengono tagliate: tocca
          il punto di ogni foto che deve restare sempre visibile.
        </p>
        {photos.length > 0 && (
          <ul aria-label="Le foto scelte" className="flex flex-wrap gap-3">
            {photos.map((p, i) => (
              <li key={p.url} className="flex w-32 flex-col gap-1">
                <button
                  type="button"
                  onClick={() => setSelected(i)}
                  aria-pressed={i === selected}
                  aria-label={`Scegli il punto da tenere al centro della foto ${i + 1}${i === 0 ? ", la principale" : ""}`}
                  className={cn(
                    "relative aspect-[4/3] w-full overflow-hidden rounded-md border-2 bg-muted",
                    i === selected ? "border-primary" : "border-transparent",
                  )}
                >
                  {/* Come apparirà nei riquadri: tagliata attorno al punto scelto. */}
                  <Image src={p.url} alt="" unoptimized fill className="object-cover" style={{ objectPosition: p.focus }} />
                  {i === 0 && <span className="absolute bottom-1 left-1 rounded-sm bg-brand px-1.5 py-0.5 text-caption text-on-brand">Principale</span>}
                </button>
                <div className="flex items-center justify-between gap-1">
                  {i > 0 ? (
                    <button type="button" onClick={() => makeMain(i)} className="text-caption font-semibold text-primary hover:underline">
                      Metti per prima
                    </button>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    onClick={() => removePhoto(i)}
                    aria-label={`Togli la foto ${i + 1}`}
                    className="grid size-8 place-items-center rounded-full text-ink-2 hover:bg-muted hover:text-error"
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-2">
          <PhotoPicker
            label={photos.length ? "Cambia tutte le foto" : "Scegli le foto"}
            ariaLabel={`Foto ${isAgency ? "dell'immobile" : "del lavoro"}: ${photos.length ? "cambia tutte le foto" : "scegli le foto"}`}
            onPick={(files) => pickPhotos(files, true)}
          />
          {photos.length > 0 && photos.length < PROJECT_PHOTOS.max && <PhotoPicker label="Aggiungi altre foto" onPick={(files) => pickPhotos(files, false)} />}
        </div>
        {current && (
          <div className="flex flex-col gap-2 rounded-md border border-line bg-page p-3">
            <p className="text-body-s">
              <strong>Foto {selected + 1}</strong>: tocca il punto da tenere al centro.{" "}
              {current.focus !== "50% 50%" && (
                <button type="button" onClick={() => setFocus(selected, "50% 50%")} className="font-semibold text-primary hover:underline">
                  Rimetti al centro
                </button>
              )}
            </p>
            {/* Foto intera: il clic dà il punto in percentuale della foto. Da tastiera resta al centro. */}
            <div className="relative self-start">
              <Image
                src={current.url}
                alt={`Anteprima intera della foto ${selected + 1}`}
                unoptimized
                width={640}
                height={480}
                className="block h-auto max-h-80 w-auto max-w-full cursor-crosshair rounded-sm"
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  const x = Math.round(((e.clientX - r.left) / r.width) * 100);
                  const y = Math.round(((e.clientY - r.top) / r.height) * 100);
                  setFocus(selected, `${Math.min(100, Math.max(0, x))}% ${Math.min(100, Math.max(0, y))}%`);
                }}
              />
              <span
                aria-hidden
                className="pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-primary/60 shadow"
                style={{ left: current.focus.split(" ")[0], top: current.focus.split(" ")[1] }}
              />
            </div>
          </div>
        )}
      </fieldset>
      {isAgency ? (
        <div className="grid gap-4 sm:grid-cols-4">
          <Field label="Contratto" htmlFor="pf-contract" required>
            <Select id="pf-contract" name="contract" defaultValue="sale" required>
              {PROPERTY_CONTRACTS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Prezzo (€)" htmlFor="pf-price" help="Al mese per gli affitti, base d'asta per l'asta">
            <Input id="pf-price" name="priceEuro" type="number" min={0} inputMode="numeric" />
          </Field>
          <Field label="Metri quadri" htmlFor="pf-sqm">
            <Input id="pf-sqm" name="sqm" type="number" min={0} inputMode="numeric" />
          </Field>
          <Field label="Locali" htmlFor="pf-rooms">
            <Input id="pf-rooms" name="rooms" type="number" min={0} inputMode="numeric" />
          </Field>
        </div>
      ) : (
        <label className="inline-flex items-center gap-2 text-body-s">
          <input type="checkbox" name="hasBeforeAfter" className="size-4" /> Ho le foto prima e dopo
        </label>
      )}
      {canVideo && (
        <Field label="Video" htmlFor="pf-video" help="Link di YouTube o Vimeo (incluso nel piano Premium)">
          <Input id="pf-video" name="videoUrl" type="url" inputMode="url" placeholder="https://www.youtube.com/watch?v=…" />
        </Field>
      )}
      <Field label="Descrizione" htmlFor="pf-description" required help="Poche righe: cosa avete fatto, materiali, tempi. Massimo 300 caratteri">
        <Textarea id="pf-description" name="description" required minLength={10} maxLength={300} />
      </Field>
      <label className="flex items-start gap-2 text-body-s">
        <input type="checkbox" name="inInspiration" className="mt-0.5 size-4 shrink-0" />
        <span>
          Mostra anche nella pagina <a href="/ispirazione" target="_blank" className="font-semibold text-primary underline">Ispirazione</a>
          <span className="block text-caption text-ink-2">Se non la spunti, {isAgency ? "l'immobile resta" : "il lavoro resta"} solo nella tua scheda pubblica.</span>
        </span>
      </label>
      {(photoError ?? state.error) && (
        <p role="alert" className="text-body-s text-error">
          {photoError ?? state.error}
        </p>
      )}
      {state.ok && <p className="text-body-s text-brand">{state.ok}</p>}
      <Button type="submit" disabled={pending || preparing} className="self-start">
        <Plus aria-hidden /> {preparing ? "Preparo le foto…" : pending ? "Salvataggio…" : "Pubblica il lavoro"}
      </Button>
    </form>
  );
}

/** Pulsante che apre la scelta dei file (campo nascosto dentro l'etichetta, raggiungibile da tastiera). */
function PhotoPicker({ label, ariaLabel, onPick }: { label: string; ariaLabel?: string; onPick: (files: File[]) => void }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-line bg-surface px-4 py-2 text-body-s font-semibold hover:border-primary has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary">
      <ImagePlus className="size-4" aria-hidden />
      {label}
      <input
        type="file"
        aria-label={ariaLabel}
        multiple
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={(e) => {
          onPick(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
    </label>
  );
}
