import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ redirect: vi.fn() }));
vi.mock("next/navigation", () => nav);

import PortalProjectPage from "@/app/(portal)/portal/projects/[id]/page";
import { getNavigationForRoles } from "@/components/layout/navigation";

// The client's routes may only reach client components: every file they load is followed here, so a staff editor or
// a 3D viewer cannot come back through a shared component.

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const CLIENT_ROUTES = ["app/(app)/portal", "app/(portal)"];

const STAFF_ONLY = [
  /^features\/(furniture|rooms|kitchen|walkin|portal)\/components\/(layout-editor|visualization|viewer3d|staff)\//,
  /^features\/(furniture|kitchen|rooms|manufacturing|production|changes|hardware)\/components\//,
  /^features\/furniture\/visualization\//,
  /^features\/walkin\/components\/(create-film-button|film-scene|encode-film|upload-film)/,
  /^features\/projects\/components\/hub\//,
];
const STAFF_PACKAGES = /^(three|konva|react-konva|@react-three\/.+)$/;

const filesIn = (dir: string): string[] =>
  readdirSync(join(ROOT, dir)).flatMap((name) => {
    const path = `${dir}/${name}`;
    return statSync(join(ROOT, path)).isDirectory() ? filesIn(path) : /\.tsx?$/.test(name) ? [path] : [];
  });

/** Imports that end up in the running page (`import type` does not). */
const importsOf = (source: string) =>
  [...source.matchAll(/(?:^|\n)\s*(?:import|export)\s+(?!type\b)(?:[^"';]*?\sfrom\s+)?"([^"]+)"|import\(\s*"([^"]+)"\s*\)/g)].map((m) => m[1] ?? m[2]);

function fileOf(specifier: string, from: string): string | null {
  const base = specifier.startsWith("@/") ? join(ROOT, specifier.slice(2)) : specifier.startsWith(".") ? resolve(ROOT, dirname(from), specifier) : null;
  if (!base) return null;
  const found = [`${base}.ts`, `${base}.tsx`, join(base, "index.ts"), base].find((path) => existsSync(path) && statSync(path).isFile());
  return found && /\.tsx?$/.test(found) ? relative(ROOT, found).replaceAll("\\", "/") : null;
}

function reach(entries: string[]) {
  const files = new Map<string, string | null>(entries.map((path) => [path, null]));
  const packages = new Set<string>();
  for (const [path] of files)
    for (const specifier of importsOf(readFileSync(join(ROOT, path), "utf8"))) {
      const file = fileOf(specifier, path);
      if (file && !files.has(file)) files.set(file, path);
      if (!file && !/^[.@]\//.test(specifier)) packages.add(specifier);
    }
  return { files, packages };
}

// The shared shell around /portal counts too.
const entries = [...CLIENT_ROUTES.flatMap(filesIn), "app/(app)/layout.tsx"];

describe("client routes", () => {
  it("never load a staff component, an editor or a 3D viewer", () => {
    const { files, packages } = reach(entries);
    // The walk itself is found, so the search does follow the imports.
    expect(files.has("features/walkin/components/walkin-film.tsx")).toBe(true);
    expect(files.has("features/walkin/walk.ts")).toBe(true);
    const staff = [...files].filter(([path]) => STAFF_ONLY.some((rule) => rule.test(path))).map(([path, from]) => `${path} (from ${from})`);
    expect(staff).toEqual([]);
    expect([...packages].filter((name) => STAFF_PACKAGES.test(name))).toEqual([]);
  });

  it("recognises a staff route, so the rule above is not empty", () => {
    const { files, packages } = reach(["app/(app)/projects/[id]/rooms/[roomId]/furniture/page.tsx"]);
    expect([...files.keys()].some((path) => STAFF_ONLY.some((rule) => rule.test(path)))).toBe(true);
    expect([...packages].some((name) => STAFF_PACKAGES.test(name))).toBe(true);
  });

  it("have no viewer route and no link to one, nor to the staff side", () => {
    expect(entries.filter((path) => /viewer|editor/.test(path))).toEqual([]);
    // Every address written in the client's files, whether in a link, a `router.push` or a helper.
    const clientFiles = [...reach(entries).files.keys()].filter((path) => /^(app|features\/portal|features\/walkin\/components)\//.test(path));
    const addresses = clientFiles.flatMap((path) => [...readFileSync(join(ROOT, path), "utf8").matchAll(/(?:href=\{?|push\(|replace\(|redirect\(|return )["`](\/[^"`]*)/g)].map((m) => m[1]));
    expect(addresses).toContain("/portal/projects/${projectId}${screen ? ");
    expect(addresses.filter((path) => !path.startsWith("/portal"))).toEqual([]);
  });

  it("open a project in the walk-in", async () => {
    await PortalProjectPage({ params: Promise.resolve({ id: "p1" }), searchParams: Promise.resolve({}) });
    expect(nav.redirect).toHaveBeenCalledWith("/portal/projects/p1/ec-brenda");
  });

  it("give the client's menu nothing but the portal", () => {
    expect(getNavigationForRoles(["client"]).map((item) => item.href)).toEqual(["/portal"]);
  });
});
