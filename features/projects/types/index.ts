import type { Tables } from "@/types/database";

import type { ProjectFormField } from "../schemas/project-form";

export type PersonSummary = Pick<Tables<"profiles">, "id" | "full_name" | "email">;

export type ProjectListItem = Pick<
  Tables<"projects">,
  "id" | "code" | "name" | "project_type" | "status" | "created_at" | "updated_at" | "deleted_at"
> & {
  customer: Pick<Tables<"customers">, "id" | "name">;
  assignee: PersonSummary | null;
  internals: Pick<Tables<"project_internals">, "estimated_price"> | null;
};

export type ProjectListResult = {
  projects: ProjectListItem[];
  total: number;
  page: number;
  pageCount: number;
  /** The requested page is past the last page. */
  outOfRange: boolean;
};

export type ProjectDetails = Pick<
  Tables<"projects">,
  | "id"
  | "code"
  | "name"
  | "description"
  | "project_type"
  | "status"
  | "assigned_to"
  | "created_at"
  | "updated_at"
  | "deleted_at"
> & {
  customer: Pick<Tables<"customers">, "id" | "name" | "email" | "phone" | "city" | "deleted_at">;
  assignee: PersonSummary | null;
  creator: PersonSummary | null;
  internals: Pick<Tables<"project_internals">, "estimated_price" | "internal_notes"> | null;
};

export type ProjectVersion = Pick<
  Tables<"project_versions">,
  "id" | "version_number" | "label" | "notes" | "created_at"
> & { author: PersonSummary | null };

export type ProjectVersionDetails = ProjectVersion & Pick<Tables<"project_versions">, "snapshot">;

export type ProjectHistoryEntry = Pick<
  Tables<"audit_logs">,
  "id" | "action" | "table_name" | "created_at"
> & { actor: PersonSummary | null };

/** What the current user may do with a project. */
export type ProjectPermissions = {
  isAdmin: boolean;
  /** Admin, or employee assigned as lead/designer. */
  canEdit: boolean;
};

export type CustomerOption = { id: string; name: string; city: string | null };
export type EmployeeOption = { id: string; name: string };

export type ProjectActionResult = {
  error?: string;
  fieldErrors?: Partial<Record<ProjectFormField, string>>;
};
