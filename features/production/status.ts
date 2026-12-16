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
  design_approved: "Design approved",
  materials_preparation: "Materials preparation",
  cutting: "Cutting",
  edge_banding: "Edge banding",
  drilling: "Drilling",
  assembly: "Assembly",
  quality_control: "Quality control",
  ready_for_installation: "Ready for installation",
  installation: "Installation",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type Priority = (typeof PRIORITIES)[number];
export const PRIORITY_LABELS: Record<Priority, string> = { low: "Low", normal: "Normal", high: "High", urgent: "Urgent" };

export const TASK_STATUSES = ["todo", "in_progress", "blocked", "done", "cancelled"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_STATUS_LABELS: Record<TaskStatus, string> = { todo: "To do", in_progress: "In progress", blocked: "Blocked", done: "Done", cancelled: "Cancelled" };

export const INSTALLATION_STATUSES = ["planned", "in_progress", "completed", "cancelled"] as const;
export type InstallationStatus = (typeof INSTALLATION_STATUSES)[number];
export const INSTALLATION_STATUS_LABELS: Record<InstallationStatus, string> = { planned: "Planned", in_progress: "In progress", completed: "Completed", cancelled: "Cancelled" };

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
