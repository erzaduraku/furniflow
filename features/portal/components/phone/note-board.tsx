"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type MouseEvent, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

import { submitChangeRequest } from "../../actions/portal-actions";
import { PORTAL } from "../../labels";
import { MAX_NOTES, NOTE_CATEGORIES, noteTitle, pinFromTap, pinInBox, sendInOrder, type NoteCategory, type Pin } from "../../pins";
import { footerButton } from "./phone-ui";
import { pictureWithPin } from "./pin-picture";

const L = PORTAL.notes;

type Draft = { category: NoteCategory; text: string; pin: Pin | null };
type Size = { width: number; height: number };

const EMPTY: Draft = { category: "colors", text: "", pin: null };

type Props = {
  projectId: string;
  reviewId: string;
  /** The stop of the walk-in the request is about; saved in the request's title. */
  stop: string | null;
  picture: string | null;
  backHref: string;
  sentHref: string;
  children?: ReactNode;
};

/** Tap the picture, choose what it is about, write it down; several notes go out together, each as its own request. */
export function NoteBoard({ projectId, reviewId, stop, picture, backHref, sentHref, children }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [drafts, setDrafts] = useState<Draft[]>([EMPTY]);
  const [active, setActive] = useState(0);
  const [error, setError] = useState<string>();
  const image = useRef<HTMLImageElement>(null);
  const [size, setSize] = useState<{ box: Size; image: Size } | null>(null);
  const draft = drafts[active];

  const measure = () => {
    const el = image.current;
    if (el?.naturalWidth) setSize({ box: { width: el.clientWidth, height: el.clientHeight }, image: { width: el.naturalWidth, height: el.naturalHeight } });
  };
  // The picture may be complete before React attaches `onLoad`; the observer also fires once at the start.
  useEffect(() => {
    if (!image.current) return;
    const observer = new ResizeObserver(measure);
    observer.observe(image.current);
    return () => observer.disconnect();
  }, []);

  const update = (patch: Partial<Draft>) => {
    setError(undefined);
    setDrafts((all) => all.map((d, i) => (i === active ? { ...d, ...patch } : d)));
  };
  const add = (pin: Draft["pin"]) => {
    if (drafts.length >= MAX_NOTES) return;
    setDrafts((all) => [...all, { ...EMPTY, pin }]);
    setActive(drafts.length);
  };
  const remove = (index: number) => {
    const rest = drafts.filter((_, i) => i !== index);
    setDrafts(rest.length ? rest : [EMPTY]);
    setActive(Math.max(0, rest.length - 1));
  };

  const tap = (e: MouseEvent<HTMLButtonElement>) => {
    if (!size) return;
    const rect = e.currentTarget.getBoundingClientRect();
    // From the keyboard there is no position: the middle of the picture.
    const at = e.detail === 0 ? { x: rect.width / 2, y: rect.height / 2 } : { x: e.clientX - rect.left, y: e.clientY - rect.top };
    const pin = pinFromTap(at, size.box, size.image);
    if (!pin) return;
    // A note that is already written stays where it is; the tap starts the next one.
    if (draft.text.trim() && draft.pin) add(pin);
    else update({ pin });
  };

  const written = drafts.filter((d) => d.text.trim());
  const send = () => {
    const missing = drafts.findIndex((d) => !d.text.trim() && (d.pin !== null || drafts.length === 1));
    if (missing >= 0) {
      setActive(missing);
      return setError(L.needText);
    }
    if (written.length === 0) return setError(L.needText);
    startTransition(async () => {
      const left = await sendInOrder(written, (note) => sendNote(note, drafts.indexOf(note) + 1));
      setDrafts(left.length ? left : [EMPTY]);
      setActive(0);
      if (left.length) return setError(L.failed);
      router.push(sentHref);
    });
  };

  const sendNote = async (note: Draft, number: number): Promise<boolean> => {
    const form = new FormData();
    form.set("projectId", projectId);
    form.set("designReviewId", reviewId);
    form.set("category", note.category);
    form.set("title", noteTitle(note.text, stop));
    form.set("description", note.text.trim());
    if (image.current?.naturalWidth) form.set("image", await pictureWithPin(image.current, note.pin, number));
    return (await submitChangeRequest(form)).ok;
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col bg-background">
      <div className="relative" inert={pending}>
        <Link href={backHref} aria-label={L.backToPicture} className="absolute top-3 left-3 z-10 flex size-11 items-center justify-center rounded-full bg-card shadow-sm">
          <ArrowLeft className="size-5" aria-hidden />
        </Link>
        {picture ? (
          <div className="relative h-105 overflow-hidden bg-muted">
            <button type="button" onClick={tap} aria-label={L.tap} className="absolute inset-0 size-full">
              {/* Signed, short-lived storage URL: plain <img>. `crossOrigin`: the pin is drawn on a copy of it. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img ref={image} src={picture} crossOrigin="anonymous" alt={stop ?? L.picture} onLoad={measure} className="size-full object-cover" />
            </button>
            {!drafts.some((d) => d.pin) && (
              <p className="pointer-events-none absolute top-5 right-3 rounded-full bg-foreground/75 px-3 py-1.5 text-xs font-semibold text-white">{L.tap}</p>
            )}
            {size &&
              drafts.map((d, i) => {
                if (!d.pin) return null;
                const at = pinInBox(d.pin, size.box, size.image);
                const on = i === active;
                return (
                  <button
                    key={i}
                    type="button"
                    aria-label={L.pin(i + 1)}
                    aria-pressed={on}
                    onClick={() => setActive(i)}
                    style={at}
                    className="absolute flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center"
                  >
                    <span className={cn("flex size-8.5 items-center justify-center rounded-full border-3 text-sm font-bold shadow", on ? "border-white bg-primary text-primary-foreground" : "border-primary bg-card text-primary")}>
                      {i + 1}
                    </span>
                    {on && (
                      <span className={cn("absolute bottom-11 w-max max-w-44 truncate rounded-lg bg-card px-2.5 py-1.5 text-[13px] font-semibold shadow", size.box.width - at.left < 100 ? "right-0" : at.left < 100 ? "left-0" : "")}>
                        {L.bubble(d.text.trim())}
                      </span>
                    )}
                  </button>
                );
              })}
          </div>
        ) : (
          <div className="h-20 bg-muted" />
        )}
      </div>

      <main inert={pending} className="relative -mt-4.5 flex-1 space-y-4 rounded-t-[18px] bg-card px-4 pt-5 pb-4">
        <section className="space-y-3">
          <h1 className="text-[19px] font-semibold text-balance">{L.heading(active + 1)}</h1>
          <div role="group" aria-label={L.kind} className="flex flex-wrap gap-2">
            {NOTE_CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={draft.category === c}
                onClick={() => update({ category: c })}
                className={cn("min-h-11 rounded-full border border-line-strong bg-card px-4 text-sm font-semibold", draft.category === c && "border-accent bg-accent text-primary")}
              >
                {L.categories[c]}
              </button>
            ))}
          </div>
          <label className="block space-y-1.5">
            <span className="text-[13px] font-semibold text-ink-2">{L.own}</span>
            <Textarea value={draft.text} onChange={(e) => update({ text: e.target.value })} maxLength={2000} rows={2} placeholder={L.placeholder} className="bg-card text-base" />
          </label>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </section>

        {drafts.length > 1 && (
          <ul className="divide-y rounded-card border bg-card px-3">
            {drafts.map((d, i) =>
              i === active ? null : (
                <li key={i} className="flex items-center gap-1 py-1">
                  <span className="min-w-0 flex-1 truncate text-sm">{L.item(i + 1, d.text.trim() || "—")}</span>
                  <Button variant="ghost" className="h-11 text-primary" onClick={() => setActive(i)}>
                    {L.edit}
                  </Button>
                  <Button variant="ghost" className="h-11 text-muted-foreground" onClick={() => remove(i)}>
                    {L.remove}
                  </Button>
                </li>
              ),
            )}
          </ul>
        )}
        {draft.text.trim() && drafts.length < MAX_NOTES && (
          <Button variant="outline" className="h-11 w-full bg-card" onClick={() => add(null)}>
            {L.add}
          </Button>
        )}
        {children}
      </main>

      <footer className="sticky bottom-0 z-10 flex border-t bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <Button className={footerButton()} disabled={pending} onClick={send}>
          {pending ? L.sending : L.send(Math.max(1, written.length))}
        </Button>
      </footer>
    </div>
  );
}
