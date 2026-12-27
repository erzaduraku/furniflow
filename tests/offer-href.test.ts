import { describe, expect, it, vi } from "vitest";

import { offerHrefForProject } from "@/features/quotations/offer-href";

const PROJECT = "11111111-1111-4111-8111-111111111111";

function mockClient(result: { data: { id: string; status: string }[] | null; error: { message: string } | null }) {
  const calls: unknown[][] = [];
  const chain: Record<string, unknown> = {};
  for (const method of ["select", "eq", "is", "order", "limit"])
    chain[method] = (...args: unknown[]) => {
      calls.push([method, ...args]);
      return chain;
    };
  chain.then = (resolve: (value: unknown) => void) => resolve(result);
  return { client: { from: vi.fn(() => chain) } as never, calls };
}

describe("offerHrefForProject", () => {
  it("opens the project's latest version that is neither superseded nor archived", async () => {
    const { client, calls } = mockClient({ data: [{ id: "q-1", status: "draft" }, { id: "q-0", status: "sent" }], error: null });
    expect(await offerHrefForProject(client, PROJECT)).toBe("/quotations/q-1");
    expect(calls).toEqual(
      expect.arrayContaining([
        ["eq", "project_id", PROJECT],
        ["is", "superseded_at", null],
        ["is", "archived_at", null],
        ["order", "created_at", { ascending: false }],
      ]),
    );
  });

  it("prefers a live offer to a later cancelled or rejected one", async () => {
    const cancelled = { id: "q-2", status: "cancelled" };
    expect(await offerHrefForProject(mockClient({ data: [cancelled, { id: "q-1", status: "accepted" }], error: null }).client, PROJECT)).toBe("/quotations/q-1");
    expect(await offerHrefForProject(mockClient({ data: [cancelled], error: null }).client, PROJECT)).toBe("/quotations/q-2");
  });

  it("leads to the new-quotation form when the project has none", async () => {
    expect(await offerHrefForProject(mockClient({ data: [], error: null }).client, PROJECT)).toBe(`/quotations/new?project=${PROJECT}`);
  });

  it("does not mistake a failed read for a project without an offer", async () => {
    await expect(offerHrefForProject(mockClient({ data: null, error: { message: "down" } }).client, PROJECT)).rejects.toThrow("Failed to load");
  });
});
