import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { HOME_PATH, LOGIN_PATH, isPublicPath, loginRedirectPath } from "@/lib/auth/routes";
import type { Database } from "@/types/database";

import { getSupabaseEnv } from "./env";

/**
 * Refreshes the Supabase session cookie and redirects signed-out users to the login page.
 * This is an optimistic check for fast redirects; layouts verify roles on the server and
 * RLS enforces access in the database.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, publishableKey } = getSupabaseEnv();

  const supabase = createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  // Do not run code between creating the client and this call: it triggers the token refresh.
  const { data } = await supabase.auth.getClaims();
  const isSignedIn = Boolean(data?.claims);
  const { pathname, search } = request.nextUrl;

  if (!isSignedIn && !isPublicPath(pathname)) {
    return redirectWithCookies(request, response, loginRedirectPath(pathname, search));
  }
  if (isSignedIn && pathname === LOGIN_PATH) {
    return redirectWithCookies(request, response, HOME_PATH);
  }
  return response;
}

/** Redirects while keeping any refreshed auth cookies and cache headers. */
function redirectWithCookies(request: NextRequest, source: NextResponse, path: string) {
  const redirect = NextResponse.redirect(new URL(path, request.url));
  source.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  for (const header of ["cache-control", "expires", "pragma"]) {
    const value = source.headers.get(header);
    if (value) redirect.headers.set(header, value);
  }
  return redirect;
}
