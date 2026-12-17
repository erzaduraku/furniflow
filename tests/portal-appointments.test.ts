import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { groupPortalAppointments, type PortalAppointment } from "@/features/portal/appointments";
import { listPortalAppointments } from "@/features/portal/queries/portal-queries";

const PROJECT = "11111111-1111-4111-8111-111111111111";
const row = (id: string, starts: string, status = "scheduled"): PortalAppointment => ({
  id,
  kind: "measurement",
  starts_at: starts,
  ends_at: new Date(new Date(starts).getTime() + 3600_000).toISOString(),
  status,
});

describe("listPortalAppointments", () => {
  it("reads through portal_appointments only and keeps the five client-safe fields", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [{ ...row("a1", "2026-12-20T09:00:00.000Z"), notes: "staff only" }], error: null });
    const from = vi.fn();
    const result = await listPortalAppointments({ rpc, from } as never, PROJECT);
    expect(rpc).toHaveBeenCalledWith("portal_appointments", { p_project_id: PROJECT });
    expect(from).not.toHaveBeenCalled();
    expect(Object.keys(result[0] ?? {}).sort()).toEqual(["ends_at", "id", "kind", "starts_at", "status"]);
  });

  it("does not query with an invalid project id", async () => {
    const rpc = vi.fn();
    expect(await listPortalAppointments({ rpc } as never, "not-a-uuid")).toEqual([]);
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("groupPortalAppointments", () => {
  it("hides cancelled, splits upcoming and past", () => {
    const now = new Date("2026-12-18T12:00:00Z");
    const groups = groupPortalAppointments(
      [row("past", "2026-12-10T09:00:00Z"), row("later", "2026-12-28T09:00:00Z"), row("soon", "2026-12-19T09:00:00Z"), row("x", "2026-12-20T09:00:00Z", "cancelled"), row("done", "2026-12-19T15:00:00Z", "done")],
      now,
    );
    expect(groups.upcoming.map((r) => r.id)).toEqual(["soon", "later"]);
    expect(groups.past.map((r) => r.id)).toEqual(["done", "past"]);
  });
});
