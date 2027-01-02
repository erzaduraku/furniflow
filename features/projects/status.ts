import { PROJECT_STATUSES, PROJECT_TYPES, type ProjectStatus, type ProjectType } from "@/lib/validation/project";

export { PROJECT_STATUSES, PROJECT_TYPES, type ProjectStatus, type ProjectType };

export const STATUS_LABELS: Record<ProjectStatus, string> = {
  draft: "E re",
  designing: "Në dizajn",
  waiting_for_client_approval: "Pret miratimin",
  approved: "Miratuar",
  in_production: "Në prodhim",
  ready_for_installation: "Gati për montim",
  installed: "Montuar",
  completed: "Përfunduar",
  cancelled: "Anuluar",
};

export const TYPE_LABELS: Record<ProjectType, string> = {
  kitchen: "Kuzhinë",
  wardrobe: "Dollap",
  living_room: "Dhomë ndenjeje",
  bathroom: "Banjo",
  bedroom: "Dhomë gjumi",
  office: "Zyrë",
  hallway: "Korridor",
  custom_furniture: "Tjetër",
};

/** Allowed status changes. Mirrors `private.project_status_allowed` in the database. */
export const STATUS_TRANSITIONS: Record<ProjectStatus, readonly ProjectStatus[]> = {
  draft: ["designing", "cancelled"],
  designing: ["draft", "waiting_for_client_approval", "cancelled"],
  waiting_for_client_approval: ["designing", "approved", "cancelled"],
  approved: ["designing", "in_production", "cancelled"],
  in_production: ["ready_for_installation", "cancelled"],
  ready_for_installation: ["in_production", "installed", "cancelled"],
  installed: ["ready_for_installation", "completed"],
  completed: [],
  cancelled: ["draft"],
};

/** Statuses that still need the customer; archiving a customer is blocked while any exist. */
export const OPEN_PROJECT_STATUSES = PROJECT_STATUSES.filter(
  (status) => status !== "completed" && status !== "cancelled",
);

export function isProjectStatus(value: string): value is ProjectStatus {
  return (PROJECT_STATUSES as readonly string[]).includes(value);
}

export function canTransition(from: string, to: string): boolean {
  if (!isProjectStatus(from) || !isProjectStatus(to)) return false;
  return from === to || STATUS_TRANSITIONS[from].includes(to);
}

/** The current status followed by the statuses it can move to. */
export function statusOptions(current: string): ProjectStatus[] {
  return isProjectStatus(current) ? [current, ...STATUS_TRANSITIONS[current]] : [...PROJECT_STATUSES];
}

export function statusLabel(value: string): string {
  return isProjectStatus(value) ? STATUS_LABELS[value] : value;
}

/**
 * The status people see: an approved project with a running production order is in production, and one back at
 * "Dizajni" (journey step 1) no longer waits for the client.
 */
export function shownStatus(status: string, hasOrder: boolean, step?: number): string {
  if (step === 1 && status === "waiting_for_client_approval") return "designing";
  return status === "approved" && hasOrder ? "in_production" : status;
}

const VERSION_CHANGES: Record<string, string> = {
  "Project created": "Projekti u krijua",
  "Name changed": "Emri ndryshoi",
  "Project type changed": "Lloji i projektit ndryshoi",
  "Description updated": "Përshkrimi u përditësua",
  "Assignee changed": "Përgjegjësi ndryshoi",
  "Customer changed": "Klienti ndryshoi",
  "Site address updated": "Adresa e montimit u përditësua",
};

/** Change summary of a saved version; the database writes it in English ("Name changed; Status: draft → designing"). */
export function versionLabelSq(label: string): string {
  return label
    .split("; ")
    .map((change) => {
      const status = /^Status: (\w+) → (\w+)$/.exec(change);
      if (status) return `Statusi: ${statusLabel(status[1])} → ${statusLabel(status[2])}`;
      const review = /^Design version (\d+) published for client review$/.exec(change);
      if (review) return `Versioni ${review[1]} i dizajnit u dërgua për miratim`;
      return VERSION_CHANGES[change] ?? change;
    })
    .join("; ");
}

export function typeLabel(value: string): string {
  return (PROJECT_TYPES as readonly string[]).includes(value) ? TYPE_LABELS[value as ProjectType] : value;
}
