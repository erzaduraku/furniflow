import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database, Json } from "@/types/database";

import type { ManualCheckItem, PaymentKind, PaymentMethod } from "../preproduction";

/*
 * Tables and functions of the pre-production migration, typed by hand until it is applied and `npm run db:types`
 * regenerates `types/database.ts`. Delete this file then.
 */

type Table<Row, Insert = Partial<Row>> = { Row: Row; Insert: Insert; Update: Partial<Row>; Relationships: [] };

export type PaymentDbRow = {
  project_id: string;
  kind: PaymentKind;
  percent: number | string;
  amount: number | string | null;
  due_date: string | null;
  paid_date: string | null;
  method: PaymentMethod | null;
};

export type CheckDbRow = {
  project_id: string;
  item: ManualCheckItem | "override";
  done_at: string | null;
  done_by: string | null;
  note: string | null;
  requested_at: string | null;
};

type Public = Database["public"];
type Extended = Omit<Database, "public"> & {
  public: Omit<Public, "Tables" | "Functions"> & {
    Tables: Public["Tables"] & { project_payments: Table<PaymentDbRow>; preproduction_checks: Table<CheckDbRow> };
    Functions: Public["Functions"] & {
      project_design_current: { Args: { p_project_id: string }; Returns: Json };
      project_deposit_paid_on: { Args: { p_project_id: string }; Returns: string | null };
      restore_approved_design: { Args: { p_review_id: string }; Returns: undefined };
      request_from_client: { Args: { p_project_id: string; p_item: string; p_message: string }; Returns: undefined };
    };
  };
};

export const preproductionDb = (supabase: SupabaseClient<Database>) => supabase as unknown as SupabaseClient<Extended>;

/** The migration is not applied yet: missing table (PostgREST cache / Postgres) or missing function. */
export const isMissingSchema = (code: string | undefined) => code === "PGRST205" || code === "42P01" || code === "PGRST202";
