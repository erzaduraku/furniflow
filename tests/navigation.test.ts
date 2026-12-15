import { describe, expect, it } from "vitest";

import { findNavItem, isNavItemActive } from "@/components/layout/navigation";

describe("isNavItemActive", () => {
  it("matches the root route only exactly", () => {
    expect(isNavItemActive("/", "/")).toBe(true);
    expect(isNavItemActive("/projects", "/")).toBe(false);
  });

  it("matches nested routes but not shared prefixes", () => {
    expect(isNavItemActive("/projects", "/projects")).toBe(true);
    expect(isNavItemActive("/projects/42", "/projects")).toBe(true);
    expect(isNavItemActive("/projects-archive", "/projects")).toBe(false);
  });
});

describe("findNavItem", () => {
  it("finds the dashboard for the root route", () => {
    expect(findNavItem("/")?.title).toBe("Dashboard");
  });

  it("returns undefined for unknown routes", () => {
    expect(findNavItem("/unknown")).toBeUndefined();
  });
});
