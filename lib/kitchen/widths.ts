import { WIDTH_STEP_MM, type TemplateModule } from "@/lib/templates/types";

/** Widths the workshop makes most often; others are possible but cost a little in the choice below. */
export const STANDARD_WIDTHS_MM: ReadonlySet<number> = new Set([300, 400, 450, 500, 600, 800, 900, 1000, 1200]);

/** Smallest filler strip that can be made; a smaller gap must not be left at a wall. */
export const FILLER_MIN_MM = 30;
/** Gaps up to this size are ordinary installation tolerance. */
export const GAP_TOLERANCE_MM = 5;

export const gapIsMakeable = (gap: number) => gap <= GAP_TOLERANCE_MM || gap >= FILLER_MIN_MM;

type Choice = { cost: number; widths: number[] };

const widthCost = (m: TemplateModule, w: number) => Math.abs(w - m.preferredMm) * 0.5 + (STANDARD_WIDTHS_MM.has(w) ? 0 : 25);

function options(m: TemplateModule): number[] {
  const out: number[] = [];
  for (let w = m.minMm; w <= m.maxMm; w += WIDTH_STEP_MM) out.push(w);
  return out;
}

/**
 * Widths for modules in a free length: as close as possible to the preferred ones, standard sizes first, filling the
 * length completely or leaving a filler of at least 30 mm. Null when even the smallest widths are too wide.
 */
export function chooseWidths(modules: readonly TemplateModule[], availableMm: number): { widths: number[]; leftoverMm: number; cost: number } | null {
  let states = new Map<number, Choice>([[0, { cost: 0, widths: [] }]]);
  for (const m of modules) {
    const next = new Map<number, Choice>();
    for (const [total, s] of states) {
      for (const w of options(m)) {
        const t = total + w;
        if (t > availableMm) break;
        const cost = s.cost + widthCost(m, w);
        const known = next.get(t);
        if (!known || cost < known.cost) next.set(t, { cost, widths: [...s.widths, w] });
      }
    }
    states = next;
  }
  let best: { widths: number[]; leftoverMm: number; cost: number } | null = null;
  for (const [total, s] of [...states].sort((x, y) => y[0] - x[0])) {
    const leftoverMm = availableMm - total;
    const cost = s.cost + (leftoverMm > GAP_TOLERANCE_MM ? 60 + leftoverMm * 0.6 : 0) + (gapIsMakeable(leftoverMm) ? 0 : 1000);
    if (!best || cost < best.cost) best = { widths: s.widths, leftoverMm, cost };
  }
  return best;
}
