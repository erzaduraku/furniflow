export const PRODUCTION_STAGES = [
  "design_approved",
  "materials_preparation",
  "cutting",
  "edge_banding",
  "drilling",
  "assembly",
  "quality_control",
  "ready_for_installation",
  "installation",
  "completed",
] as const;
export type ProductionStage = (typeof PRODUCTION_STAGES)[number];

export const PRODUCTION_STATUSES = [...PRODUCTION_STAGES, "cancelled"] as const;
export type ProductionStatus = (typeof PRODUCTION_STATUSES)[number];

export const PRODUCTION_STATUS_LABELS: Record<ProductionStatus, string> = {
  design_approved: "Dizajni u miratua",
  materials_preparation: "Përgatitja e materialit",
  cutting: "Prerja",
  edge_banding: "Kantimi",
  drilling: "Shpimi",
  assembly: "Montimi në punëtori",
  quality_control: "Kontrolli",
  ready_for_installation: "Gati për montim",
  installation: "Montimi te klienti",
  completed: "Përfunduar",
  cancelled: "Anuluar",
};

/** The workshop board groups the ten stages into five columns (completed is shown collapsed). */
export const PRODUCTION_STAGE_GROUPS = [
  { key: "material", label: "Materiali", stages: ["design_approved", "materials_preparation"] },
  { key: "cutting", label: "Prerja & kantimi", stages: ["cutting", "edge_banding"] },
  { key: "assembly", label: "Shpimi & montimi", stages: ["drilling", "assembly"] },
  { key: "ready", label: "Kontrolli · gati", stages: ["quality_control", "ready_for_installation"] },
  { key: "installation", label: "Montimi te klienti", stages: ["installation"] },
] as const satisfies readonly { key: string; label: string; stages: readonly ProductionStage[] }[];

export const PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type Priority = (typeof PRIORITIES)[number];
export const PRIORITY_LABELS: Record<Priority, string> = { low: "E ulët", normal: "Normale", high: "E lartë", urgent: "Urgjente" };

export const TASK_STATUSES = ["todo", "in_progress", "blocked", "done", "cancelled"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_STATUS_LABELS: Record<TaskStatus, string> = { todo: "Për t’u bërë", in_progress: "Në punë", blocked: "E bllokuar", done: "E kryer", cancelled: "E anuluar" };

export const INSTALLATION_STATUSES = ["planned", "in_progress", "completed", "cancelled"] as const;
export type InstallationStatus = (typeof INSTALLATION_STATUSES)[number];
export const INSTALLATION_STATUS_LABELS: Record<InstallationStatus, string> = { planned: "I planifikuar", in_progress: "Në punë", completed: "I përfunduar", cancelled: "I anuluar" };

export const isFinished = (status: ProductionStatus) => status === "completed" || status === "cancelled";

/**
 * One stage forward, one stage back (rework) or cancel; completed and cancelled are final.
 * Mirrors `private.production_status_allowed` in the database.
 */
export function canTransitionProduction(from: ProductionStatus, to: ProductionStatus): boolean {
  if (from === to) return true;
  if (isFinished(from)) return false;
  if (to === "cancelled") return true;
  const a = PRODUCTION_STAGES.indexOf(from as ProductionStage);
  const b = PRODUCTION_STAGES.indexOf(to as ProductionStage);
  return Math.abs(a - b) === 1;
}

export function productionStatusOptions(from: ProductionStatus): ProductionStatus[] {
  return PRODUCTION_STATUSES.filter((to) => to !== from && canTransitionProduction(from, to));
}

/** Progress in percent: completed stages out of the nine steps after "design approved". */
export function productionProgress(status: ProductionStatus): number | null {
  if (status === "cancelled") return null;
  return Math.round((PRODUCTION_STAGES.indexOf(status) / (PRODUCTION_STAGES.length - 1)) * 100);
}

/** Dashboard groups. */
export const STATUS_GROUPS = {
  active: PRODUCTION_STAGES.filter((s) => s !== "completed"),
  waiting_for_materials: ["materials_preparation"],
  cutting: ["cutting", "edge_banding", "drilling"],
  assembly: ["assembly"],
  quality_control: ["quality_control"],
  ready_for_installation: ["ready_for_installation", "installation"],
} as const satisfies Record<string, readonly ProductionStatus[]>;

export const isOverdue = (dueDate: string | null, status: TaskStatus, today: string) => !!dueDate && dueDate < today && status !== "done" && status !== "cancelled";
