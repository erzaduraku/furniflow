import { describe, expect, it } from "vitest";

import { hasAnyRole, parseRoles } from "@/lib/auth/roles";
import { getSafeRedirectPath, isPublicPath, loginRedirectPath } from "@/lib/auth/routes";
import { getNavigationForRoles } from "@/components/layout/navigation";

describe("parseRoles", () => {
  it("keeps known roles in canonical order and drops unknown values", () => {
    expect(parseRoles(["client", "superuser", null, "admin", "admin", undefined])).toEqual(["admin", "client"]);
  });
});

describe("hasAnyRole", () => {
  it("checks role intersection", () => {
    expect(hasAnyRole(["employee"], ["admin", "employee"])).toBe(true);
    expect(hasAnyRole(["client"], ["admin", "employee"])).toBe(false);
    expect(hasAnyRole([], ["admin"])).toBe(false);
  });
});

describe("getSafeRedirectPath", () => {
  it("allows same-origin relative paths", () => {
    expect(getSafeRedirectPath("/workspace?tab=1")).toBe("/workspace?tab=1");
  });

  it.each([
    ["https://evil.example"],
    ["//evil.example"],
    ["/\\evil.example"],
    ["javascript:alert(1)"],
    ["workspace"],
    [""],
    [null],
    ["/login"],
    ["/login?next=/admin"],
    ["/ok\u0000"],
  ])("rejects %j", (value) => {
    expect(getSafeRedirectPath(value)).toBe("/");
  });
});

describe("route helpers", () => {
  it("identifies public paths", () => {
    expect(isPublicPath("/login")).toBe(true);
    expect(isPublicPath("/unauthorized")).toBe(true);
    expect(isPublicPath("/")).toBe(false);
    expect(isPublicPath("/admin")).toBe(false);
    expect(isPublicPath("/login-help")).toBe(false);
  });

  it("builds login redirects that preserve the destination", () => {
    expect(loginRedirectPath("/")).toBe("/login");
    expect(loginRedirectPath("/admin", "?x=1")).toBe("/login?next=%2Fadmin%3Fx%3D1");
  });
});

describe("getNavigationForRoles", () => {
  const titles = (roles: Parameters<typeof getNavigationForRoles>[0]) =>
    getNavigationForRoles(roles).map((item) => item.title);

  it("shows items by role", () => {
    expect(titles(["admin"])).toEqual(["Dashboard", "Workspace", "Customers", "Projects", "Quotations", "Production", "Administration", "Notifications"]);
    expect(titles(["employee"])).toEqual(["Dashboard", "Workspace", "Customers", "Projects", "Production", "Notifications"]);
    expect(titles(["client"])).toEqual(["My projects", "Notifications"]);
  });
});
