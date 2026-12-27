import { beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------- module mocks
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new RedirectError(url);
  }),
}));

const session = vi.hoisted(() => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/auth/session", () => session);

const supabaseServer = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => supabaseServer);

class RedirectError extends Error {
  constructor(readonly url: string) {
    super(`redirect:${url}`);
  }
}

import { getCustomer } from "@/features/customers/queries/customer-queries";
import {
  archiveProject,
  changeProjectStatus,
  createProject,
  findCustomers,
  restoreProject,
  updateProject,
} from "@/features/projects/actions/project-actions";
import {
  buildProjectSearchFilters,
  getProjectPermissions,
  getProjectVersion,
  likePattern,
  listAssignableStaff,
  listProjects,
} from "@/features/projects/queries/project-queries";
import { projectFormSchema } from "@/features/projects/schemas/project-form";
import {
  PROJECT_PAGE_SIZE,
  hasProjectFilters,
  parseProjectSearch,
  projectListHref,
} from "@/features/projects/schemas/project-search";
import {
  OPEN_PROJECT_STATUSES,
  PROJECT_STATUSES,
  STATUS_TRANSITIONS,
  canTransition,
  statusOptions,
} from "@/features/projects/status";

// ---------------------------------------------------------------- fake Supabase client
type Call = [method: string, ...args: unknown[]];
type Result = { data?: unknown; count?: number | null; error?: { code: string; message?: string } | null };

/** Records builder calls per table and RPC calls; awaiting resolves to the next queued result. */
function fakeSupabase(results: Record<string, Result[]> = {}) {
  const calls: Record<string, Call[][]> = {};
  const next = (key: string): Result => results[key]?.shift() ?? { data: [], count: 0, error: null };
  const from = vi.fn((table: string) => {
    const chain: Call[] = [];
    (calls[table] ??= []).push(chain);
    const builder: Record<string, unknown> = new Proxy(
      {},
      {
        get(_, prop: string) {
          if (prop === "then") {
            const result = next(table);
            return (resolve: (value: Result) => unknown) => resolve({ error: null, ...result });
          }
          return (...args: unknown[]) => {
            chain.push([prop, ...args]);
            return builder;
          };
        },
      },
    );
    return builder;
  });
  const rpc = vi.fn(async (name: string) => ({ error: null, ...next(`rpc:${name}`) }));
  return { client: { from, rpc }, calls, rpc };
}

const projectId = "8f14e45f-ceea-467a-9575-6c6b4a1f1b11";
const customerId = "1f0e3dad-9990-4345-a7e0-1b2b3c4d5e6f";
const employeeId = "c9f0f895-fb98-4b91-99f5-1d2a3b4c5d6e";
const updatedAt = "2026-12-16T10:00:00.123456+00:00";

const admin = { id: "a", email: "a@x.io", fullName: null, isActive: true, roles: ["admin"] };
const employee = { id: employeeId, email: "e@x.io", fullName: null, isActive: true, roles: ["employee"] };
const client = { id: "c", email: "c@x.io", fullName: null, isActive: true, roles: ["client"] };

const validInput = {
  name: " Kitchen renovation ",
  customer_id: customerId,
  description: "",
  project_type: "kitchen",
  status: "draft",
  assigned_to: employeeId,
  estimated_price: "12500,50",
  actual_price: "",
  internal_notes: "Call before delivery",
  change_note: "",
};

const methods = (chain: Call[]) => chain.map(([method]) => method);
const find = (chain: Call[], method: string) => chain.filter(([m]) => m === method).map(([, ...args]) => args);

function useClient(results: Record<string, Result[]> = {}) {
  const fake = fakeSupabase(results);
  supabaseServer.createClient.mockResolvedValue(fake.client);
  return fake;
}

async function redirectOf(promise: Promise<unknown>): Promise<string> {
  const error = await promise.catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(RedirectError);
  return (error as RedirectError).url;
}

beforeEach(() => {
  vi.clearAllMocks();
  session.getCurrentUser.mockResolvedValue(admin);
});

// ---------------------------------------------------------------- validation
describe("projectFormSchema", () => {
  it("normalizes input", () => {
    expect(projectFormSchema.parse(validInput)).toEqual({
      name: "Kitchen renovation",
      customer_id: customerId,
      description: null,
      project_type: "kitchen",
      status: "draft",
      assigned_to: employeeId,
      estimated_price: 12500.5,
      actual_price: null,
      internal_notes: "Call before delivery",
      change_note: null,
    });
  });

  it("treats an empty assignee as unassigned", () => {
    expect(projectFormSchema.parse({ ...validInput, assigned_to: "" }).assigned_to).toBeNull();
  });

  it.each([
    [{ name: "  " }, "name"],
    [{ customer_id: "" }, "customer_id"],
    [{ customer_id: "not-a-uuid" }, "customer_id"],
    [{ project_type: "garage" }, "project_type"],
    [{ status: "design" }, "status"],
    [{ assigned_to: "x" }, "assigned_to"],
    [{ estimated_price: "-5" }, "estimated_price"],
    [{ estimated_price: "12.345" }, "estimated_price"],
    [{ estimated_price: "abc" }, "estimated_price"],
    [{ actual_price: "99999999999" }, "actual_price"],
    [{ description: "x".repeat(5001) }, "description"],
  ])("rejects %j", (override, field) => {
    const result = projectFormSchema.safeParse({ ...validInput, ...override });
    expect(result.error?.issues[0]?.path[0]).toBe(field);
  });
});

// ---------------------------------------------------------------- status transitions
describe("project status transitions", () => {
  it("allows the normal workflow and cancellation", () => {
    const flow = ["draft", "designing", "waiting_for_client_approval", "approved", "in_production", "ready_for_installation", "installed", "completed"];
    for (let i = 1; i < flow.length; i++) expect(canTransition(flow[i - 1]!, flow[i]!)).toBe(true);
    expect(canTransition("in_production", "cancelled")).toBe(true);
    expect(canTransition("cancelled", "draft")).toBe(true);
  });

  it("rejects skipped steps, leaving completed and unknown statuses", () => {
    expect(canTransition("draft", "completed")).toBe(false);
    expect(canTransition("designing", "in_production")).toBe(false);
    expect(canTransition("completed", "draft")).toBe(false);
    expect(canTransition("draft", "design")).toBe(false);
  });

  it("lists the current status first, then allowed targets", () => {
    expect(statusOptions("approved")).toEqual(["approved", "designing", "in_production", "cancelled"]);
    expect(statusOptions("completed")).toEqual(["completed"]);
  });

  it("covers every status and only targets known statuses", () => {
    expect(Object.keys(STATUS_TRANSITIONS).sort()).toEqual([...PROJECT_STATUSES].sort());
    for (const targets of Object.values(STATUS_TRANSITIONS)) {
      for (const target of targets) expect(PROJECT_STATUSES).toContain(target);
    }
    expect(OPEN_PROJECT_STATUSES).not.toContain("completed");
    expect(OPEN_PROJECT_STATUSES).not.toContain("cancelled");
  });
});

// ---------------------------------------------------------------- search params
describe("project search params", () => {
  it("falls back to defaults for missing or invalid values", () => {
    expect(parseProjectSearch({})).toEqual({
      q: "", customer: "", status: "", type: "", assignee: "", view: "active", sort: "newest", page: 1,
    });
    expect(parseProjectSearch({ status: "done", type: "garage", assignee: "x", sort: "evil", page: "0", view: "all" })).toMatchObject({
      status: "", type: "", assignee: "", sort: "newest", page: 1, view: "active",
    });
  });

  it("keeps valid values and builds URLs without defaults", () => {
    const params = parseProjectSearch({ q: " oak ", customer: "ana", status: "approved", type: "kitchen", assignee: "none", sort: "oldest", page: "3" });
    expect(hasProjectFilters(params)).toBe(true);
    expect(projectListHref(params)).toBe("/projects?q=oak&customer=ana&status=approved&type=kitchen&assignee=none&sort=oldest&page=3");
    expect(projectListHref({ page: 1, sort: "newest", view: "active" })).toBe("/projects");
    expect(projectListHref({ view: "archived" })).toBe("/projects?view=archived");
  });
});

// ---------------------------------------------------------------- queries
describe("project queries", () => {
  it("matches every search word against name or code and escapes wildcards", () => {
    expect(buildProjectSearchFilters(" oak  50%")).toEqual([
      'name.ilike."%oak%",code.ilike."%oak%"',
      'name.ilike."%50\\\\%%",code.ilike."%50\\\\%%"',
    ]);
    expect(likePattern("a_b")).toBe("%a\\_b%");
  });

  it("applies filters, sorting and server-side pagination", async () => {
    const { client, calls } = fakeSupabase({ projects: [{ data: [{ id: projectId }], count: 45 }] });
    const params = parseProjectSearch({ q: "oak", customer: "ana k", status: "approved", type: "kitchen", assignee: employeeId, sort: "oldest", page: "2" });
    const result = await listProjects(client as never, params);

    const chain = calls.projects![0]!;
    expect(String(find(chain, "select")[0]![0])).toContain("customer:customers!inner(id, name)");
    expect(find(chain, "select")[0]![1]).toEqual({ count: "exact" });
    expect(find(chain, "is")).toContainEqual(["deleted_at", null]);
    expect(find(chain, "or")).toHaveLength(1);
    expect(find(chain, "ilike")).toEqual([["customer.name", "%ana%"], ["customer.name", "%k%"]]);
    expect(find(chain, "eq")).toEqual([["status", "approved"], ["project_type", "kitchen"], ["assigned_to", employeeId]]);
    expect(find(chain, "order")[0]).toEqual(["created_at", { ascending: true }]);
    expect(find(chain, "range")).toEqual([[PROJECT_PAGE_SIZE, 2 * PROJECT_PAGE_SIZE - 1]]);
    expect(result).toMatchObject({ total: 45, page: 2, pageCount: 3, outOfRange: false });
  });

  it("lists archived and unassigned projects", async () => {
    const { client, calls } = fakeSupabase();
    await listProjects(client as never, parseProjectSearch({ view: "archived", assignee: "none" }));
    const chain = calls.projects![0]!;
    expect(find(chain, "not")).toEqual([["deleted_at", "is", null]]);
    expect(find(chain, "is")).toEqual([["assigned_to", null]]);
    expect(find(chain, "order")[0]).toEqual(["created_at", { ascending: false }]);
  });

  it("reports pages past the end", async () => {
    const { client } = fakeSupabase({ projects: [{ data: null, error: { code: "PGRST103" } }] });
    const result = await listProjects(client as never, parseProjectSearch({ page: "9" }));
    expect(result.outOfRange).toBe(true);
  });

  it("derives permissions from the role and project membership", async () => {
    const { client } = fakeSupabase({
      project_members: [{ data: { member_role: "designer" } }, { data: { member_role: "viewer" } }, { data: null }],
    });
    expect(await getProjectPermissions(client as never, admin as never, projectId)).toEqual({ isAdmin: true, canEdit: true });
    expect(await getProjectPermissions(client as never, employee as never, projectId)).toEqual({ isAdmin: false, canEdit: true });
    expect(await getProjectPermissions(client as never, employee as never, projectId)).toEqual({ isAdmin: false, canEdit: false });
    expect(await getProjectPermissions(client as never, employee as never, projectId)).toEqual({ isAdmin: false, canEdit: false });
  });

  it("lists active staff once, sorted by name", async () => {
    const { client } = fakeSupabase({
      user_roles: [{
        data: [
          { profile: { id: "2", full_name: "Zana", email: "z@x.io", is_active: true } },
          { profile: { id: "1", full_name: null, email: "arben@x.io", is_active: true } },
          { profile: { id: "2", full_name: "Zana", email: "z@x.io", is_active: true } },
          { profile: { id: "3", full_name: "Gone", email: "g@x.io", is_active: false } },
        ],
      }],
    });
    expect(await listAssignableStaff(client as never)).toEqual([{ id: "1", name: "arben@x.io" }, { id: "2", name: "Zana" }]);
  });

  it("rejects invalid version references without querying", async () => {
    const { client, calls } = fakeSupabase();
    expect(await getProjectVersion(client as never, projectId, 0)).toBeNull();
    expect(await getProjectVersion(client as never, "x", 1)).toBeNull();
    expect(calls.project_versions).toBeUndefined();
  });

  it("loads a customer's projects with type, status and creation date (customer project history)", async () => {
    const { client, calls } = fakeSupabase({ customers: [{ data: null }] });
    await getCustomer(client as never, customerId);
    const chain = calls.customers![0]!;
    expect(String(find(chain, "select")[0]![0])).toContain("projects(id, code, name, status, project_type, created_at, updated_at)");
    expect(find(chain, "is")).toContainEqual(["projects.deleted_at", null]);
  });
});

// ---------------------------------------------------------------- create
describe("createProject", () => {
  it("creates the project in one RPC call and redirects to it", async () => {
    const { rpc } = useClient({ "rpc:create_project": [{ data: projectId }] });
    expect(await redirectOf(createProject(validInput))).toBe(`/projects/${projectId}?saved=created`);
    expect(rpc).toHaveBeenCalledWith("create_project", {
      p_customer_id: customerId,
      p_name: "Kitchen renovation",
      p_description: undefined,
      p_project_type: "kitchen",
      p_status: "draft",
      p_assigned_to: employeeId,
      p_estimated_price: 12500.5,
      p_internal_notes: "Call before delivery",
      p_actual_price: undefined,
    });
  });

  it("returns field errors without calling the database", async () => {
    const { rpc } = useClient();
    const result = await createProject({ ...validInput, name: "", customer_id: "" });
    expect(result.fieldErrors).toMatchObject({ name: expect.any(String), customer_id: expect.any(String) });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    [{ code: "23503" }, "customer_id"],
    [{ code: "23514", message: "The customer of this project is archived" }, "customer_id"],
    [{ code: "23514", message: "Projects can only be assigned to active workshop staff" }, "assigned_to"],
  ])("maps database error %j to a field error", async (error, field) => {
    useClient({ "rpc:create_project": [{ data: null, error }] });
    const result = await createProject(validInput);
    expect(result.fieldErrors).toHaveProperty(field);
  });

  it.each([[employee], [client], [{ ...admin, isActive: false }], [null]])("is refused for %j", async (user) => {
    session.getCurrentUser.mockResolvedValue(user);
    const { rpc } = useClient();
    expect((await createProject(validInput)).error).toMatch(/Nuk ke leje/);
    expect(rpc).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------- edit
describe("updateProject", () => {
  const current = { status: "draft", assigned_to: employeeId, customer_id: customerId };

  it("saves with the loaded updated_at and the change description", async () => {
    const { rpc } = useClient({ projects: [{ data: current }], "rpc:update_project": [{ data: updatedAt }] });
    const input = { ...validInput, status: "designing", assigned_to: "", actual_price: "14000", change_note: "Client call" };
    expect(await redirectOf(updateProject(projectId, updatedAt, input))).toBe(`/projects/${projectId}?saved=updated`);
    expect(rpc).toHaveBeenCalledWith("update_project", expect.objectContaining({
      p_project_id: projectId,
      p_expected_updated_at: updatedAt,
      p_status: "designing",
      p_assigned_to: undefined,
      p_actual_price: 14000,
      p_change_note: "Client call",
    }));
  });

  it("keeps the assignee and ignores the actual price for employees", async () => {
    session.getCurrentUser.mockResolvedValue(employee);
    const { rpc } = useClient({ projects: [{ data: current }], "rpc:update_project": [{ data: updatedAt }] });
    await redirectOf(updateProject(projectId, updatedAt, { ...validInput, assigned_to: "", actual_price: "1" }));
    expect(rpc).toHaveBeenCalledWith("update_project", expect.objectContaining({
      p_assigned_to: employeeId,
      p_actual_price: undefined,
    }));
  });

  it("rejects customer changes and disallowed status changes", async () => {
    const { rpc } = useClient({ projects: [{ data: current }, { data: current }] });
    expect((await updateProject(projectId, updatedAt, { ...validInput, customer_id: projectId })).fieldErrors).toHaveProperty("customer_id");
    expect((await updateProject(projectId, updatedAt, { ...validInput, status: "completed" })).fieldErrors).toHaveProperty("status");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("reports a concurrent change instead of overwriting it", async () => {
    useClient({ projects: [{ data: current }], "rpc:update_project": [{ data: null, error: { code: "40001" } }] });
    expect((await updateProject(projectId, updatedAt, validInput)).error).toMatch(/ndryshoi dikush tjetër/);
  });

  it("maps refused updates and missing projects", async () => {
    useClient({ projects: [{ data: current }, { data: null }], "rpc:update_project": [{ data: null, error: { code: "42501" } }] });
    expect((await updateProject(projectId, updatedAt, validInput)).error).toMatch(/Nuk ke leje/);
    expect((await updateProject(projectId, updatedAt, validInput)).error).toMatch(/nuk ekziston më/);
  });

  it("is refused for clients and invalid ids", async () => {
    session.getCurrentUser.mockResolvedValue(client);
    expect((await updateProject(projectId, updatedAt, validInput)).error).toMatch(/Nuk ke leje/);
    session.getCurrentUser.mockResolvedValue(admin);
    expect((await updateProject("x", updatedAt, validInput)).error).toMatch(/nuk ekziston më/);
  });
});

// ---------------------------------------------------------------- status change
describe("changeProjectStatus", () => {
  const current = { status: "draft", updated_at: updatedAt, customer_id: customerId };

  it("updates an allowed status guarded by updated_at", async () => {
    const { calls } = useClient({ projects: [{ data: current }, { data: [{ id: projectId }] }] });
    expect(await changeProjectStatus(projectId, updatedAt, "designing")).toEqual({});
    const update = calls.projects![1]!;
    expect(find(update, "update")).toEqual([[{ status: "designing" }]]);
    expect(find(update, "eq")).toContainEqual(["updated_at", updatedAt]);
  });

  it("rejects stale pages, disallowed and unknown statuses", async () => {
    useClient({ projects: [{ data: current }, { data: current }] });
    expect((await changeProjectStatus(projectId, "2026-01-01T00:00:00+00:00", "designing")).error).toMatch(/ndryshoi dikush tjetër/);
    expect((await changeProjectStatus(projectId, updatedAt, "completed")).error).toMatch(/nuk lejohet/);
    expect((await changeProjectStatus(projectId, updatedAt, "done")).error).toMatch(/Status i panjohur/);
  });

  it("reports a refused update (viewer) as not allowed", async () => {
    session.getCurrentUser.mockResolvedValue(employee);
    useClient({ projects: [{ data: current }, { data: [] }] });
    expect((await changeProjectStatus(projectId, updatedAt, "designing")).error).toMatch(/Nuk ke leje/);
  });
});

// ---------------------------------------------------------------- archive / restore
describe("archive and restore", () => {
  it("archives (soft delete) and redirects to archived projects", async () => {
    const { calls } = useClient({ projects: [{ data: { id: projectId, customer_id: customerId } }] });
    expect(await redirectOf(archiveProject(projectId))).toBe("/projects?tab=archived");
    const chain = calls.projects![0]!;
    expect(methods(chain)).not.toContain("delete");
    expect(String((find(chain, "update")[0]![0] as { deleted_at: string }).deleted_at)).toMatch(/^\d{4}-/);
    expect(find(chain, "is")).toEqual([["deleted_at", null]]);
  });

  it("restores and explains when the customer is archived", async () => {
    useClient({
      projects: [
        { data: { id: projectId, customer_id: customerId } },
        { data: null, error: { code: "23514", message: "The customer of this project is archived" } },
      ],
    });
    expect(await redirectOf(restoreProject(projectId))).toBe(`/projects/${projectId}?saved=restored`);
    expect((await restoreProject(projectId)).error).toMatch(/Riktheje klientin më parë/);
  });

  it("is admin-only", async () => {
    session.getCurrentUser.mockResolvedValue(employee);
    const { calls } = useClient();
    expect((await archiveProject(projectId)).error).toMatch(/Nuk ke leje/);
    expect((await restoreProject(projectId)).error).toMatch(/Nuk ke leje/);
    expect(calls.projects).toBeUndefined();
  });
});

describe("findCustomers", () => {
  it("searches active customers for admins only", async () => {
    const { calls } = useClient({ customers: [{ data: [{ id: customerId, name: "Ana K", city: null }] }] });
    expect(await findCustomers("ana")).toHaveLength(1);
    expect(find(calls.customers![0]!, "is")).toEqual([["deleted_at", null]]);

    session.getCurrentUser.mockResolvedValue(employee);
    expect(await findCustomers("ana")).toEqual([]);
  });
});
