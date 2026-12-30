/** Screens of the kitchen wizard, in the order of its numbered steps. */

export const STEP_SLUGS = ["dhoma", "dyer", "kuzhina", "rregullo", "perfundo"] as const;
export type StepSlug = (typeof STEP_SLUGS)[number];

export function stepOf(pathname: string): { slug: StepSlug; index: number } {
  const last = pathname.split("/").filter(Boolean).pop();
  const slug = STEP_SLUGS.find((s) => s === last) ?? "dhoma";
  return { slug, index: STEP_SLUGS.indexOf(slug) };
}

export const kitchenPath = (projectId: string) => `/projects/${projectId}/kitchen`;
export const stepPath = (projectId: string, roomId: string, slug: StepSlug) => `${kitchenPath(projectId)}/${roomId}/${slug}`;
