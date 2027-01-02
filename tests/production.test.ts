import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const session = vi.hoisted(() => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/auth/session", () => session);
const supabaseServer = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => supabaseServer);
const projects = vi.hoisted(() => ({ getProject: vi.fn(), getProjectPermissions: vi.fn() }));
vi.mock("@/features/projects/queries/project-queries", () => projects);
const freshness = vi.hoisted(() => ({ getSnapshotFreshness: vi.fn() }));
vi.mock("@/features/manufacturing/queries/freshness", () => freshness);
const workshop = vi.hoisted(() => ({ ensureManufacturing: vi.fn() }));
vi.mock("@/features/manufacturing/queries/ensure", () => workshop);
const prodQueries = vi.hoisted(() => ({ getProductionOrder: vi.fn() }));
vi.mock("@/features/production/queries/production-queries", () => prodQueries);

import {
  changeProductionStatus,
  createProductionOrder,
  createProductionTask,
  scheduleInstallation,
  updateTaskProgress,
} from "@/features/production/actions/production-actions";
import { installationSchema, parseProductionSearch, productionListHref, taskSchema } from "@/features/production/schemas";
import { canTransitionProduction, isOverdue, PRODUCTION_STAGES, productionProgress, productionStatusOptions } from "@/features/production/status";

const PROJECT = "11111111-1111-4111-8111-111111111111";
const ORDER = "66666666-6666-4666-8666-666666666666";
const TASK = "77777777-7777-4777-8777-777777777777";
const SNAP = "44444444-4444-4444-8444-444444444444";
const EMP = "88888888-8888-4888-8888-888888888888";

const admin = { id: "a", email: "a@x.io", fullName: null, isActive: true, roles: ["admin"] };
const employee = { id: EMP, email: "e@x.io", fullName: null, isActive: true, roles: ["employee"] };
const client = { id: "c", email: "c@x.io", fullName: null, isActive: true, roles: ["client"] };

function mockSupabase(result: { data?: unknown; error?: { code: string; message: string } | null } = {}) {
  const calls: { table: string; op: string; row?: unknown }[] = [];
  const rpc = vi.fn(async () => ({ data: result.data ?? "inst-1", error: result.error ?? null }));
  const from = vi.fn((table: string) => {
    const chain: Record<string, unknown> = {};
    for (const m of ["eq", "select"]) chain[m] = vi.fn(() => chain);
    for (const op of ["insert", "update", "delete"])
      chain[op] = vi.fn((row?: unknown) => {
        calls.push({ table, op, row });
        return chain;
      });
    chain.single = vi.fn(async () => ({ data: result.error ? null : { id: ORDER }, error: result.error ?? null }));
    chain.maybeSingle = vi.fn(async () => ({ data: result.error ? null : (result.data ?? { id: ORDER }), error: result.error ?? null }));
    chain.then = (resolve: (v: unknown) => void) => resolve({ data: null, error: result.error ?? null });
    return chain;
  });
  supabaseServer.createClient.mockResolvedValue({ from, rpc });
  return { calls, rpc };
}

const order = (over: Record<string, unknown> = {}) => ({
  id: ORDER,
  status: "cutting",
  assigned_to: null,
  updated_at: "2026-12-16T10:00:00Z",
  project: { id: PROJECT },
  tasks: [
    { id: TASK, status: "todo", assigned_to: EMP },
    { id: "t2", status: "done", assigned_to: null },
  ],
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  session.getCurrentUser.mockResolvedValue(admin);
  projects.getProject.mockResolvedValue({ id: PROJECT, name: "Kitchen", code: "P26-0001", status: "approved", deleted_at: null });
  projects.getProjectPermissions.mockResolvedValue({ isAdmin: true, canEdit: true });
  freshness.getSnapshotFreshness.mockResolvedValue({ snapshot: { id: SNAP, inputHash: "abcdef1234", projectVersion: 5 }, usable: true, reason: null });
  workshop.ensureManufacturing.mockResolvedValue({ ok: true, snapshot: null, materials: [] });
  prodQueries.getProductionOrder.mockResolvedValue(order());
});

describe("production workflow rules", () => {
  it("moves one stage at a time, allows rework and cancel, and keeps final states final", () => {
    expect(canTransitionProduction("design_approved", "materials_preparation")).toBe(true);
    expect(canTransitionProduction("design_approved", "cutting")).toBe(false);
    expect(canTransitionProduction("quality_control", "assembly")).toBe(true);
    expect(canTransitionProduction("assembly", "cancelled")).toBe(true);
    expect(canTransitionProduction("completed", "installation")).toBe(false);
    expect(canTransitionProduction("cancelled", "design_approved")).toBe(false);
    expect(productionStatusOptions("cutting")).toEqual(["materials_preparation", "edge_banding", "cancelled"]);
    expect(PRODUCTION_STAGES).toHaveLength(10);
  });

  it("reports progress and overdue tasks", () => {
    expect(productionProgress("design_approved")).toBe(0);
    expect(productionProgress("completed")).toBe(100);
    expect(productionProgress("assembly")).toBe(56);
    expect(productionProgress("cancelled")).toBeNull();
    expect(isOverdue("2026-12-01", "in_progress", "2026-12-16")).toBe(true);
    expect(isOverdue("2026-12-01", "done", "2026-12-16")).toBe(false);
    expect(isOverdue(null, "todo", "2026-12-16")).toBe(false);
  });

  it("validates deadlines and installation windows", () => {
    const task = { title: "Cut carcasses", stage: "cutting", priority: "high", assignedTo: "", plannedStartDate: "2026-12-20", dueDate: "2026-12-18" };
    expect(taskSchema.safeParse(task).success).toBe(false);
    expect(taskSchema.safeParse({ ...task, dueDate: "2026-12-21" }).success).toBe(true);
    const inst = { plannedStart: "2027-01-10T08:00:00.000Z", plannedEnd: "2027-01-10T07:00:00.000Z", address: "Rruga 2", status: "planned", team: [] };
    expect(installationSchema.safeParse(inst).success).toBe(false);
    expect(installationSchema.safeParse({ ...inst, plannedEnd: "2027-01-10T16:00:00.000Z" }).success).toBe(true);
  });

  it("parses dashboard filters safely", () => {
    const p = parseProductionSearch({ group: "bogus", priority: "urgent", sort: "due", page: "-3", assignee: "x" });
    expect(p).toMatchObject({ group: "active", priority: "urgent", sort: "due", page: 1, assignee: "" });
    expect(productionListHref({ ...p, view: "list" })).toBe("/production?priority=urgent&view=list&sort=due");
  });
});

describe("production order creation", () => {
  const input = { projectId: PROJECT, quotationId: "", priority: "high", plannedStartDate: "2027-01-04", plannedCompletionDate: "2027-01-20", assignedTo: EMP, notes: "" };

  it("records the manufacturing snapshot and project version it was created from", async () => {
    const { calls } = mockSupabase();
    expect(await createProductionOrder(input)).toEqual({ ok: true, id: ORDER });
    expect(calls[0]).toMatchObject({
      table: "production_orders",
      op: "insert",
      row: { project_id: PROJECT, manufacturing_snapshot_id: SNAP, source_project_version: 5, source_input_hash: "abcdef1234", quotation_id: null, priority: "high", assigned_to: EMP },
    });
  });

  it("requires an approved project, current manufacturing data and permission", async () => {
    mockSupabase();
    projects.getProject.mockResolvedValue({ id: PROJECT, name: "Kitchen", code: "P26-0001", status: "designing", deleted_at: null });
    expect(await createProductionOrder(input)).toMatchObject({ ok: false, error: expect.stringMatching(/miratohet/) });

    projects.getProject.mockResolvedValue({ id: PROJECT, name: "Kitchen", code: "P26-0001", status: "approved", deleted_at: null });
    freshness.getSnapshotFreshness.mockResolvedValue({ snapshot: null, usable: false, reason: "The manufacturing data has blocking errors." });
    expect(await createProductionOrder(input)).toMatchObject({ ok: false, error: expect.stringMatching(/blocking/) });

    session.getCurrentUser.mockResolvedValue(employee);
    projects.getProjectPermissions.mockResolvedValue({ isAdmin: false, canEdit: false });
    expect(await createProductionOrder(input)).toMatchObject({ ok: false, error: expect.stringMatching(/Nuk ke leje/) });

    session.getCurrentUser.mockResolvedValue(client);
    expect(await createProductionOrder(input)).toMatchObject({ ok: false, error: expect.stringMatching(/Nuk ke leje/) });
    expect(await createProductionOrder({ ...input, plannedCompletionDate: "2027-01-01" })).toMatchObject({ ok: false });
  });

  it("surfaces database rejections of unauthorized assignees", async () => {
    mockSupabase({ error: { code: "23514", message: "The assignee has no access to this project" } });
    expect(await createProductionOrder(input)).toMatchObject({ ok: false, error: "Personi i caktuar nuk ka qasje në këtë projekt." });
  });
});

describe("production status, tasks and installation", () => {
  it("rejects invalid stage changes and completing with open tasks", async () => {
    const { calls } = mockSupabase();
    expect(await changeProductionStatus(ORDER, "t", "assembly")).toMatchObject({ ok: false, error: expect.stringMatching(/nuk lejohet/) });
    expect(await changeProductionStatus(ORDER, "t", "edge_banding")).toEqual({ ok: true });
    expect(calls).toEqual([{ table: "production_orders", op: "update", row: { status: "edge_banding" } }]);
    prodQueries.getProductionOrder.mockResolvedValue(order({ status: "installation" }));
    expect(await changeProductionStatus(ORDER, "t", "completed")).toMatchObject({ ok: false, error: expect.stringMatching(/detyrat/) });
  });

  it("lets the assigned employee move the stage but not other employees", async () => {
    mockSupabase();
    session.getCurrentUser.mockResolvedValue(employee);
    projects.getProjectPermissions.mockResolvedValue({ isAdmin: false, canEdit: false });
    expect(await changeProductionStatus(ORDER, "t", "edge_banding")).toMatchObject({ ok: false, error: expect.stringMatching(/Nuk ke leje/) });
    prodQueries.getProductionOrder.mockResolvedValue(order({ assigned_to: EMP }));
    expect(await changeProductionStatus(ORDER, "t", "edge_banding")).toEqual({ ok: true });
  });

  it("lets managers create tasks and assignees update their own task progress", async () => {
    const { calls } = mockSupabase();
    expect(await createProductionTask(ORDER, { title: "Edge band fronts", stage: "edge_banding", priority: "normal", assignedTo: EMP, dueDate: "2027-01-05" })).toEqual({ ok: true });
    expect(calls[0]).toMatchObject({ table: "production_tasks", op: "insert", row: { production_order_id: ORDER, assigned_to: EMP, stage: "edge_banding", due_date: "2027-01-05" } });

    session.getCurrentUser.mockResolvedValue(employee);
    projects.getProjectPermissions.mockResolvedValue({ isAdmin: false, canEdit: false });
    expect(await createProductionTask(ORDER, { title: "x", stage: "cutting", priority: "normal" })).toMatchObject({ ok: false });
    expect(await updateTaskProgress(ORDER, TASK, "done", "Finished, 2 boards left")).toEqual({ ok: true });
    expect(calls.at(-1)).toMatchObject({ op: "update", row: { status: "done", notes: "Finished, 2 boards left" } });
    expect(await updateTaskProgress(ORDER, "99999999-9999-4999-8999-999999999999", "done")).toMatchObject({ ok: false });
  });

  it("schedules installations in one RPC and reports team conflicts", async () => {
    const { rpc } = mockSupabase();
    const input = { plannedStart: "2027-01-10T08:00:00.000Z", plannedEnd: "2027-01-10T16:00:00.000Z", address: "Rruga 2", contactName: "Arta", contactPhone: "+383 49 111", contactEmail: "", status: "planned", notes: "", team: [EMP, EMP] };
    expect(await scheduleInstallation(ORDER, input)).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith("schedule_installation", expect.objectContaining({ p_production_order_id: ORDER, p_team: [EMP] }));

    mockSupabase({ error: { code: "23P01", message: "booked" } });
    expect(await scheduleInstallation(ORDER, input)).toMatchObject({ ok: false, error: expect.stringMatching(/i zënë/) });

    session.getCurrentUser.mockResolvedValue(employee);
    projects.getProjectPermissions.mockResolvedValue({ isAdmin: false, canEdit: false });
    expect(await scheduleInstallation(ORDER, input)).toMatchObject({ ok: false, error: expect.stringMatching(/Nuk ke leje/) });
  });
});
