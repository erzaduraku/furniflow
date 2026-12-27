import type { PostgrestError } from "@supabase/supabase-js";

import { dbMessageSq } from "@/lib/i18n/db-messages";

import { CLIENT_PORTAL } from "./labels";

export type PortalActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

export const NOT_ALLOWED = CLIENT_PORTAL.errors.notAllowed;

/**
 * User-facing message for a database error. Messages raised by our own functions (codes 22xxx, 55000, P0002, 42501,
 * 23514) are shown in Albanian; anything else gets a generic message.
 */
export function portalError(error: Pick<PostgrestError, "code" | "message">, fallback: string = CLIENT_PORTAL.errors.generic): string {
  switch (error.code) {
    case "42501":
      return dbMessageSq(error.message, NOT_ALLOWED);
    case "22023":
    case "22001":
    case "55000":
    case "P0002":
    case "23514":
      return dbMessageSq(error.message, fallback);
    case "23505":
      return CLIENT_PORTAL.errors.exists;
    default:
      return fallback;
  }
}
