import { z } from "zod";

import { PROJECT_STATUSES, PROJECT_TYPES } from "@/lib/validation/project";

export const PROJECT_SORTS = ["newest", "oldest"] as const;
export type ProjectSort = (typeof PROJECT_SORTS)[number];
export const PROJECT_VIEWS = ["active", "archived"] as const;
export type ProjectView = (typeof PROJECT_VIEWS)[number];
export const PROJECT_PAGE_SIZE = 20;
/** `assignee` value for projects without an assignee. */
export const UNASSIGNED = "none";

const firstValue = (value: unknown) => (Array.isArray(value) ? value[0] : value);
const text = (max: number) => z.preprocess(firstValue, z.string().trim().max(max).catch("")).default("");

/** URL search params for the project list. Invalid values fall back to defaults instead of erroring. */
export const projectSearchSchema = z.object({
  q: text(100),
  customer: text(100),
  status: z.preprocess(firstValue, z.enum(PROJECT_STATUSES).or(z.literal("")).catch("")).default(""),
  type: z.preprocess(firstValue, z.enum(PROJECT_TYPES).or(z.literal("")).catch("")).default(""),
  assignee: z
    .preprocess(firstValue, z.uuid().or(z.literal(UNASSIGNED)).or(z.literal("")).catch(""))
    .default(""),
  view: z.preprocess(firstValue, z.enum(PROJECT_VIEWS).catch("active")).default("active"),
  sort: z.preprocess(firstValue, z.enum(PROJECT_SORTS).catch("newest")).default("newest"),
  page: z.preprocess(firstValue, z.coerce.number().int().min(1).max(100_000).catch(1)).default(1),
});

export type ProjectSearchParams = z.output<typeof projectSearchSchema>;

export function parseProjectSearch(params: Record<string, string | string[] | undefined>): ProjectSearchParams {
  return projectSearchSchema.parse(params);
}

export function hasProjectFilters(params: ProjectSearchParams): boolean {
  return Boolean(params.q || params.customer || params.status || params.type || params.assignee);
}

/** Builds a /projects URL, omitting default values. */
export function projectListHref(params: Partial<ProjectSearchParams>): string {
  const search = new URLSearchParams();
  if (params.q) search.set("q", params.q);
  if (params.customer) search.set("customer", params.customer);
  if (params.status) search.set("status", params.status);
  if (params.type) search.set("type", params.type);
  if (params.assignee) search.set("assignee", params.assignee);
  if (params.view && params.view !== "active") search.set("view", params.view);
  if (params.sort && params.sort !== "newest") search.set("sort", params.sort);
  if (params.page && params.page > 1) search.set("page", String(params.page));
  const query = search.toString();
  return query ? `/projects?${query}` : "/projects";
}
