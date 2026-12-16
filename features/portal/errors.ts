import type { PostgrestError } from "@supabase/supabase-js";

export type PortalActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

export const NOT_ALLOWED = "You are not allowed to do this.";

/**
 * User-facing message for a database error. Messages raised by the client-portal functions are written for users
 * (codes 22xxx, 55000, P0002, 42501 with our own text); anything else gets a generic message.
 */
export function portalError(error: Pick<PostgrestError, "code" | "message">, fallback = "Something went wrong. Please try again."): string {
  switch (error.code) {
    case "42501":
      return error.message && !error.message.startsWith("new row violates") && !error.message.startsWith("permission denied") ? error.message : NOT_ALLOWED;
    case "22023":
    case "22001":
    case "55000":
    case "P0002":
      return error.message || fallback;
    case "23514":
      return error.message && !error.message.includes("violates check constraint") ? error.message : fallback;
    case "23505":
      return "This already exists.";
    default:
      return fallback;
  }
}
