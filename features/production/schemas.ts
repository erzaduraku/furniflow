import { z } from "zod";

import { optionalEmail, optionalPhone, optionalText, requiredText } from "@/lib/validation/common";

import { INSTALLATION_STATUSES, PRIORITIES, PRODUCTION_STAGES, PRODUCTION_STATUSES, TASK_STATUSES } from "./status";

const emptyToNull = (v: unknown) => (v === undefined || (typeof v === "string" && v.trim() === "") ? null : v);
const optionalDate = z.preprocess(emptyToNull, z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Shkruaj një datë të vlefshme.").nullable());
const optionalUuid = z.preprocess(emptyToNull, z.uuid().nullable());

const datesInOrder = (start: string | null, end: string | null) => !start || !end || end >= start;

export const productionOrderCreateSchema = z
  .object({
    projectId: z.uuid(),
    quotationId: optionalUuid,
    priority: z.enum(PRIORITIES),
    plannedStartDate: optionalDate,
    plannedCompletionDate: optionalDate,
    assignedTo: optionalUuid,
    notes: optionalText(5000),
  })
  .refine((v) => datesInOrder(v.plannedStartDate, v.plannedCompletionDate), { message: "Data e përfundimit nuk mund të jetë para datës së fillimit.", path: ["plannedCompletionDate"] });
export type ProductionOrderCreateInput = z.input<typeof productionOrderCreateSchema>;

export const productionOrderUpdateSchema = z
  .object({
    priority: z.enum(PRIORITIES),
    plannedStartDate: optionalDate,
    plannedCompletionDate: optionalDate,
    assignedTo: optionalUuid,
    notes: optionalText(5000),
  })
  .refine((v) => datesInOrder(v.plannedStartDate, v.plannedCompletionDate), { message: "Data e përfundimit nuk mund të jetë para datës së fillimit.", path: ["plannedCompletionDate"] });

export const productionStatusSchema = z.enum(PRODUCTION_STATUSES);

export const taskSchema = z
  .object({
    title: requiredText(200),
    description: optionalText(5000),
    stage: z.enum(PRODUCTION_STAGES),
    assignedTo: optionalUuid,
    priority: z.enum(PRIORITIES),
    plannedStartDate: optionalDate,
    dueDate: optionalDate,
    notes: optionalText(5000),
  })
  .refine((v) => datesInOrder(v.plannedStartDate, v.dueDate), { message: "Afati nuk mund të jetë para fillimit të planifikuar.", path: ["dueDate"] });
export type TaskInput = z.input<typeof taskSchema>;

export const taskStatusSchema = z.enum(TASK_STATUSES);

export const installationSchema = z
  .object({
    plannedStart: z.iso.datetime({ offset: true }),
    plannedEnd: z.iso.datetime({ offset: true }),
    address: requiredText(1000),
    contactName: optionalText(200),
    contactPhone: optionalPhone,
    contactEmail: optionalEmail,
    status: z.enum(INSTALLATION_STATUSES),
    notes: optionalText(5000),
    team: z.array(z.uuid()).max(20, "Ekipi mund të ketë deri në 20 anëtarë."),
  })
  .refine((v) => new Date(v.plannedEnd).getTime() > new Date(v.plannedStart).getTime(), { message: "Mbarimi duhet të jetë pas fillimit.", path: ["plannedEnd"] });
export type InstallationInput = z.input<typeof installationSchema>;

// ---------------------------------------------------------------------------------------------------- dashboard search

export const PRODUCTION_SORTS = ["newest", "oldest", "due", "priority"] as const;
export const PRODUCTION_GROUPS = ["active", "waiting_for_materials", "cutting", "assembly", "quality_control", "ready_for_installation", "completed", "cancelled", "all"] as const;
export const PRODUCTION_PAGE_SIZE = 20;

const firstValue = (value: unknown) => (Array.isArray(value) ? value[0] : value);

export const productionSearchSchema = z.object({
  q: z.preprocess(firstValue, z.string().trim().max(100).catch("")).default(""),
  group: z.preprocess(firstValue, z.enum(PRODUCTION_GROUPS).catch("active")).default("active"),
  status: z.preprocess(firstValue, z.enum(PRODUCTION_STATUSES).or(z.literal("")).catch("")).default(""),
  priority: z.preprocess(firstValue, z.enum(PRIORITIES).or(z.literal("")).catch("")).default(""),
  assignee: z.preprocess(firstValue, z.uuid().or(z.literal("")).catch("")).default(""),
  project: z.preprocess(firstValue, z.uuid().or(z.literal("")).catch("")).default(""),
  view: z.preprocess(firstValue, z.enum(["list", "board"]).catch("board")).default("board"),
  sort: z.preprocess(firstValue, z.enum(PRODUCTION_SORTS).catch("newest")).default("newest"),
  page: z.preprocess(firstValue, z.coerce.number().int().min(1).max(100_000).catch(1)).default(1),
});
export type ProductionSearchParams = z.output<typeof productionSearchSchema>;

export function parseProductionSearch(params: Record<string, string | string[] | undefined>): ProductionSearchParams {
  return productionSearchSchema.parse(params);
}

export function productionListHref(params: Partial<ProductionSearchParams>): string {
  const search = new URLSearchParams();
  if (params.q) search.set("q", params.q);
  if (params.group && params.group !== "active") search.set("group", params.group);
  if (params.status) search.set("status", params.status);
  if (params.priority) search.set("priority", params.priority);
  if (params.assignee) search.set("assignee", params.assignee);
  if (params.project) search.set("project", params.project);
  if (params.view && params.view !== "board") search.set("view", params.view);
  if (params.sort && params.sort !== "newest") search.set("sort", params.sort);
  if (params.page && params.page > 1) search.set("page", String(params.page));
  const query = search.toString();
  return query ? `/production?${query}` : "/production";
}
