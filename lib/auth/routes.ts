export const LOGIN_PATH = "/login";
export const UNAUTHORIZED_PATH = "/unauthorized";
export const HOME_PATH = "/";

/** Routes reachable without a session. Everything else requires sign-in. */
// "/k" is a client's link: the phone has no session until the client taps to open it.
const PUBLIC_PATHS = [LOGIN_PATH, UNAUTHORIZED_PATH, "/k"] as const;

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

/**
 * Returns a same-origin relative path for post-login redirects, or the fallback.
 * Rejects absolute URLs, protocol-relative URLs (//evil.com) and backslash tricks.
 */
export function getSafeRedirectPath(value: unknown, fallback: string = HOME_PATH): string {
  if (typeof value !== "string" || value.length === 0 || value.length > 2048) return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return fallback;
  if (/[\u0000-\u001f]/.test(value)) return fallback;
  if (value === LOGIN_PATH || value.startsWith(`${LOGIN_PATH}?`)) return fallback;
  return value;
}

export function loginRedirectPath(pathname: string, search = ""): string {
  const next = `${pathname}${search}`;
  if (next === HOME_PATH) return LOGIN_PATH;
  return `${LOGIN_PATH}?next=${encodeURIComponent(next)}`;
}
