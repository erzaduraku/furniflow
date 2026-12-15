import type { Tables } from "@/types/database";

import type { CustomerFormField } from "../schemas/customer-form";

export type CustomerListItem = Pick<
  Tables<"customers">,
  "id" | "first_name" | "last_name" | "email" | "phone" | "city" | "created_at"
>;

export type CustomerProject = Pick<
  Tables<"projects">,
  "id" | "code" | "name" | "status" | "project_type" | "created_at" | "updated_at"
>;

export type CustomerDetails = Pick<
  Tables<"customers">,
  | "id"
  | "first_name"
  | "last_name"
  | "email"
  | "phone"
  | "address_line1"
  | "city"
  | "internal_notes"
  | "created_at"
  | "updated_at"
> & { projects: CustomerProject[] };

export type CustomerListResult = {
  customers: CustomerListItem[];
  total: number;
  page: number;
  pageCount: number;
  /** The requested page is past the last page. */
  outOfRange: boolean;
};

export type CustomerActionResult = {
  error?: string;
  fieldErrors?: Partial<Record<CustomerFormField, string>>;
};
