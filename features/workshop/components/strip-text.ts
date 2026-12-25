import { CUT_LABELS as L } from "../labels";
import { cutSequence, type CutStrip } from "../logic/cut-sequence";
import type { OrderSheet } from "../logic/sheets";

/** The strips of one sheet, ready for the "Radha e prerjeve" list. */
export function sheetStrips(sheet: OrderSheet): CutStrip[] {
  return cutSequence(sheet.board, { kerf: sheet.group.kerf, trim: sheet.group.trim }).strips;
}

/**
 * The cuts of one strip in saw order: "Prit: K1·3 564 mm, K2·4 + K2·5 500 mm. Pastaj ndaj K2·4 + K2·5: K2·4 298 mm,
 * K2·5 298 mm. Pastaj shkurto K1·3 në 544." Parts joined with + stay one panel until their own step.
 */
export function stripText(strip: CutStrip, label: (pieceId: string) => string): string {
  const name = (ids: string[]) => (ids.length ? ids.map(label).join(" + ") : L.offcut);
  const [first, ...later] = strip.steps;
  // A strip that already has the size of its only part needs no more cuts.
  if (!first) return L.cutTo(strip.parts.map((p) => `${label(p.pieceId)} ${strip.axis === "rip" ? p.sizeX : p.sizeY} mm`).join(", "));
  const list = (pieces: { ids: string[]; size: number }[]) => pieces.map((p) => `${name(p.ids)} ${p.size} mm`).join(", ");

  const sentences = [L.cutTo(list(first.pieces))];
  let shorter: string[] = [];
  const flush = () => {
    if (shorter.length) sentences.push(L.shorten(shorter.join(", ")));
    shorter = [];
  };
  for (const step of later) {
    if (step.pieces.length === 1) {
      shorter.push(L.shortenTo(name(step.ids), step.pieces[0].size));
      continue;
    }
    flush();
    sentences.push(L.split(name(step.ids), list(step.pieces)));
  }
  flush();
  return sentences.join(" ");
}
