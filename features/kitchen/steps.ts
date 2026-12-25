/** Screens of the kitchen wizard and the numbered step each one belongs to. */

export const STEP_SLUGS = ["dhoma", "dyer", "kuzhina", "gatshme", "pershtate", "rregullo", "perfundo"] as const;
export type StepSlug = (typeof STEP_SLUGS)[number];

/** First screen of each numbered step. */
export const STEP_HOME: readonly StepSlug[] = ["dhoma", "dyer", "kuzhina", "rregullo", "perfundo"];

const STEP_INDEX: Record<StepSlug, number> = { dhoma: 0, dyer: 1, kuzhina: 2, gatshme: 2, pershtate: 2, rregullo: 3, perfundo: 4 };

export function stepOf(pathname: string): { slug: StepSlug; index: number } {
  const last = pathname.split("/").filter(Boolean).pop();
  const slug = STEP_SLUGS.find((s) => s === last) ?? "dhoma";
  return { slug, index: STEP_INDEX[slug] };
}

export const kitchenPath = (projectId: string) => `/projects/${projectId}/kitchen`;
export const stepPath = (projectId: string, roomId: string, slug: StepSlug) => `${kitchenPath(projectId)}/${roomId}/${slug}`;
