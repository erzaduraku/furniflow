import { createHash } from "node:crypto";

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const session = vi.hoisted(() => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/auth/session", () => session);
const supabaseServer = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => supabaseServer);

import { createDefaultConfig } from "@/engines/cabinet";
import { markAllNotificationsRead, markNotificationRead } from "@/features/notifications/actions";
import { createInvitation, publishDesignReview, recordDecisionForClient, revokeInvitation, shareProjectWithClient, updateChangeRequest } from "@/features/portal/actions/client-management-actions";
import { acceptInvitation, decideDesign, replyToChangeRequest, respondToQuotation, submitChangeRequest } from "@/features/portal/actions/portal-actions";
import { portalError } from "@/features/portal/errors";
import { generateInvitationToken, hashInvitationToken, invitationExpiry, invitationStatus } from "@/features/portal/invitations";
import { STAFF_PORTAL } from "@/features/portal/labels";
import { clientQuotationDocument } from "@/features/portal/pdf";
import type { ClientQuotation } from "@/features/portal/queries/portal-queries";
import { checkReferenceImage, decisionSchema, invitationTokenSchema, quotationResponseSchema } from "@/features/portal/schemas";
import { designMaterialIds, parseDesignSnapshot } from "@/features/portal/snapshot";
import { canMoveChangeRequest, CHANGE_REQUEST_TRANSITIONS, clientChangeRequestActions, quotationOpenForDecision } from "@/features/portal/status";
import { IncompletePricingError } from "@/features/quotations/pdf/quotation-pdf";

const PROJECT = "11111111-1111-4111-8111-111111111111";
const REVIEW = "22222222-2222-4222-8222-222222222222";
const QUOTE = "33333333-3333-4333-8333-333333333333";
const REQUEST = "44444444-4444-4444-8444-444444444444";
const CLIENT_ID = "55555555-5555-4555-8555-555555555555";
const ROOM = "66666666-6666-4666-8666-666666666666";
const CAB = "77777777-7777-4777-8777-777777777777";

const admin = { id: "a0000000-0000-4000-8000-000000000000", email: "a@x.io", fullName: null, isActive: true, roles: ["admin"] };
const employee = { id: "e0000000-0000-4000-8000-000000000000", email: "e@x.io", fullName: null, isActive: true, roles: ["employee"] };
const client = { id: CLIENT_ID, email: "c@x.io", fullName: null, isActive: true, roles: ["client"] };
const roleless = { id: "90000000-0000-4000-8000-000000000000", email: "n@x.io", fullName: null, isActive: true, roles: [] };

type Call = { table: string; op: string; row?: unknown; filters: [string, unknown][] };

function mockSupabase(opts: { rpcData?: unknown; error?: { code: string; message: string } | null; rows?: unknown[]; single?: unknown; maybeSingle?: unknown; count?: number } = {}) {
  const calls: Call[] = [];
  const uploads: { path: string; type?: string }[] = [];
  const rpc = vi.fn(async () => ({ data: opts.error ? null : (opts.rpcData ?? "rpc-id"), error: opts.error ?? null }));
  const from = vi.fn((table: string) => {
    const call: Call = { table, op: "select", filters: [] };
    calls.push(call);
    const chain: Record<string, unknown> = {};
    for (const m of ["eq", "is", "not", "ilike", "in", "order", "limit", "range"])
      chain[m] = vi.fn((col: string, val: unknown) => {
        call.filters.push([`${m}:${col}`, val]);
        return chain;
      });
    chain.select = vi.fn(() => chain);
    for (const op of ["insert", "update", "delete"])
      chain[op] = vi.fn((row?: unknown) => {
        call.op = op;
        call.row = row;
        return chain;
      });
    chain.single = vi.fn(async () => ({ data: opts.error ? null : (opts.single ?? { id: "new-id" }), error: opts.error ?? null }));
    chain.maybeSingle = vi.fn(async () => ({ data: opts.error ? null : (opts.maybeSingle ?? null), error: opts.error ?? null }));
    chain.then = (resolve: (v: unknown) => void) => resolve({ data: opts.error ? null : (opts.rows ?? [{ id: "row" }]), count: opts.count ?? null, error: opts.error ?? null });
    return chain;
  });
  const storage = {
    from: vi.fn(() => ({
      upload: vi.fn(async (path: string, _file: unknown, o?: { contentType?: string }) => {
        uploads.push({ path, type: o?.contentType });
        return { data: { path }, error: null };
      }),
    })),
  };
  supabaseServer.createClient.mockResolvedValue({ from, rpc, storage });
  return { calls, rpc, uploads, from };
}

beforeEach(() => {
  vi.clearAllMocks();
});

// ------------------------------------------------------------------------------------------------ invitations

describe("invitation tokens", () => {
  it("are random, URL-safe and long enough", () => {
    const a = generateInvitationToken();
    const b = generateInvitationToken();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(invitationTokenSchema.safeParse(a).success).toBe(true);
  });

  it("hash with SHA-256 hex, like the database (encode(sha256(convert_to(token, 'UTF8')), 'hex'))", () => {
    expect(hashInvitationToken("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("derive status with revoked > accepted > expired > pending", () => {
    const now = new Date("2026-12-16T12:00:00Z");
    const future = "2026-12-20T00:00:00Z";
    const past = "2026-12-01T00:00:00Z";
    expect(invitationStatus({ accepted_at: null, revoked_at: null, expires_at: future }, now)).toBe("pending");
    expect(invitationStatus({ accepted_at: null, revoked_at: null, expires_at: past }, now)).toBe("expired");
    expect(invitationStatus({ accepted_at: past, revoked_at: null, expires_at: past }, now)).toBe("accepted");
    expect(invitationStatus({ accepted_at: null, revoked_at: past, expires_at: future }, now)).toBe("revoked");
  });

  it("expire within 1 to 30 days", () => {
    const now = new Date("2026-12-16T00:00:00Z");
    expect(invitationExpiry(7, now)).toBe("2026-12-23T00:00:00.000Z");
    expect(invitationExpiry(90, now)).toBe("2027-01-15T00:00:00.000Z");
    expect(invitationExpiry(0, now)).toBe("2026-12-17T00:00:00.000Z");
  });

  it("reject malformed tokens before reaching the database", () => {
    for (const bad of ["", "short", "has spaces in it and is long", "../../../etc/passwd/../../..", "a".repeat(201)]) {
      expect(invitationTokenSchema.safeParse(bad).success).toBe(false);
    }
  });
});

// ------------------------------------------------------------------------------------------------ rules

describe("change request rules", () => {
  it("mirror the database transitions; final statuses stay final", () => {
    expect(canMoveChangeRequest("submitted", "under_review")).toBe(true);
    expect(canMoveChangeRequest("waiting_for_client", "under_review")).toBe(true);
    expect(canMoveChangeRequest("resolved", "in_progress")).toBe(false);
    expect(canMoveChangeRequest("cancelled", "submitted")).toBe(false);
    expect(canMoveChangeRequest("submitted", "unknown")).toBe(false);
    expect(CHANGE_REQUEST_TRANSITIONS.rejected).toHaveLength(0);
  });

  it("let the requesting client cancel open requests and reply only while the workshop waits", () => {
    expect(clientChangeRequestActions("submitted")).toEqual({ cancel: true, reply: false });
    expect(clientChangeRequestActions("waiting_for_client")).toEqual({ cancel: true, reply: true });
    expect(clientChangeRequestActions("resolved")).toEqual({ cancel: false, reply: false });
  });
});

describe("quotation decisions", () => {
  const today = "2026-12-16";
  it("are open only for sent/viewed, unexpired, latest versions", () => {
    expect(quotationOpenForDecision({ status: "sent", supersededAt: null, validUntil: "2026-12-31" }, today)).toBe(true);
    expect(quotationOpenForDecision({ status: "viewed", supersededAt: null, validUntil: today }, today)).toBe(true);
    expect(quotationOpenForDecision({ status: "viewed", supersededAt: null, validUntil: "2026-12-15" }, today)).toBe(false);
    expect(quotationOpenForDecision({ status: "sent", supersededAt: "2026-12-10", validUntil: "2026-12-31" }, today)).toBe(false);
    expect(quotationOpenForDecision({ status: "accepted", supersededAt: null, validUntil: "2026-12-31" }, today)).toBe(false);
  });

  it("validate comments", () => {
    expect(quotationResponseSchema.safeParse({ quotationId: QUOTE, response: "comment", comment: "  " }).success).toBe(false);
    expect(quotationResponseSchema.safeParse({ quotationId: QUOTE, response: "accepted" }).success).toBe(true);
    expect(quotationResponseSchema.safeParse({ quotationId: "not-a-uuid", response: "accepted" }).success).toBe(false);
  });
});

describe("design decisions", () => {
  it("require a comment when not approving", () => {
    expect(decisionSchema.safeParse({ reviewId: REVIEW, decision: "approved" }).success).toBe(true);
    expect(decisionSchema.safeParse({ reviewId: REVIEW, decision: "changes_requested", comment: "" }).success).toBe(false);
    expect(decisionSchema.safeParse({ reviewId: REVIEW, decision: "rejected", comment: "Too dark" }).success).toBe(true);
    expect(decisionSchema.safeParse({ reviewId: REVIEW, decision: "maybe" }).success).toBe(false);
  });
});

describe("reference images", () => {
  it("accept PNG/JPEG/WebP up to 5 MB only", () => {
    expect(checkReferenceImage({ type: "image/png", size: 1000 })).toEqual({ ok: true, ext: "png" });
    expect(checkReferenceImage({ type: "image/jpeg", size: 5 * 1024 * 1024 })).toEqual({ ok: true, ext: "jpg" });
    expect(checkReferenceImage({ type: "image/svg+xml", size: 100 }).ok).toBe(false);
    expect(checkReferenceImage({ type: "image/png", size: 5 * 1024 * 1024 + 1 }).ok).toBe(false);
    expect(checkReferenceImage({ type: "image/png", size: 0 }).ok).toBe(false);
  });
});

describe("portalError", () => {
  it("passes our own messages and hides internals", () => {
    expect(portalError({ code: "55000", message: "This design version is no longer awaiting a decision" })).toBe("Ky version i dizajnit nuk pret më vendim.");
    expect(portalError({ code: "42501", message: 'new row violates row-level security policy for table "change_requests"' })).toBe("Ky veprim nuk lejohet.");
    expect(portalError({ code: "23514", message: 'new row for relation "x" violates check constraint "y"' })).toMatch(/Diçka shkoi keq/);
    expect(portalError({ code: "XX000", message: "internal detail" })).toMatch(/Diçka shkoi keq/);
  });
});

// ------------------------------------------------------------------------------------------------ published design

function snapshotJson() {
  const base = createDefaultConfig("base_single_door", CAB);
  const config = { ...base, materials: { ...base.materials, body: "preview:white", front: "preview:oak" } };
  return {
    format: 1,
    rooms: [
      {
        room: { id: ROOM, project_id: PROJECT, name: "Kitchen", room_type: "kitchen", ceiling_height_mm: 2600 },
        walls: [
          { id: "w0", sequence: 0, name: null, start_x_mm: 0, start_y_mm: 0, end_x_mm: 4000, end_y_mm: 0, thickness_mm: 100, height_mm: null },
          { id: "w1", sequence: 1, name: null, start_x_mm: 4000, start_y_mm: 0, end_x_mm: 4000, end_y_mm: 3000, thickness_mm: 100, height_mm: null },
          { id: "w2", sequence: 2, name: null, start_x_mm: 4000, start_y_mm: 3000, end_x_mm: 0, end_y_mm: 3000, thickness_mm: 100, height_mm: null },
          { id: "w3", sequence: 3, name: null, start_x_mm: 0, start_y_mm: 3000, end_x_mm: 0, end_y_mm: 0, thickness_mm: 100, height_mm: null },
        ],
        openings: [{ id: "o1", wall_id: "w2", opening_type: "door", offset_mm: 500, width_mm: 900, height_mm: 2000, sill_height_mm: 0, swing: "left", properties: {} }],
        obstacles: [],
        furniture: [
          {
            id: CAB, project_id: PROJECT, room_id: ROOM, name: "Sink base", category: "base", cabinet_type: "base_single_door",
            width_mm: config.width, height_mm: config.height, depth_mm: config.depth, config, engine_version: 1,
            position_x_mm: 0, position_y_mm: 0, elevation_mm: 0, rotation_deg: "0.000", allow_overlap: false,
          },
          { id: "bad", project_id: PROJECT, room_id: ROOM, name: "Broken", config: { nope: true }, position_x_mm: 10, position_y_mm: 10, elevation_mm: 0, rotation_deg: 0, allow_overlap: false },
        ],
        countertops: [],
      },
    ],
  };
}

describe("published design snapshots", () => {
  it("map back to the same room document and layout the editors use", () => {
    const design = parseDesignSnapshot(snapshotJson(), "2026-12-16T10:00:00Z");
    expect(design).not.toBeNull();
    const room = design!.rooms[0];
    expect(room.doc.id).toBe(ROOM);
    expect(room.doc.walls).toHaveLength(4);
    expect(room.doc.openings[0]).toMatchObject({ wallId: "w2", type: "door", widthMm: 900 });
    expect(room.layout.cabinets).toHaveLength(1);
    expect(room.layout.cabinets[0].cabinet.placement).toEqual({ xMm: 0, yMm: 0, elevationMm: 0, rotationDeg: 0 });
    expect(room.unreadable).toBe(1);
    expect(room.layout.unplaced).toEqual([]);
    expect(room.furniture[0]).toMatchObject({ name: "Sink base", cabinetType: "base_single_door" });
  });

  it("reject unknown formats instead of guessing", () => {
    expect(parseDesignSnapshot({ format: 2, rooms: [] }, "x")).toBeNull();
    expect(parseDesignSnapshot(null, "x")).toBeNull();
    expect(parseDesignSnapshot({ format: 1, rooms: [{ room: {} }] }, "x")).toBeNull();
  });

  it("list the selected materials", () => {
    const design = parseDesignSnapshot(snapshotJson(), "2026-12-16T10:00:00Z")!;
    const ids = designMaterialIds(design);
    expect(ids).toEqual(expect.arrayContaining(["preview:oak", "preview:white"]));
    expect(ids).toEqual([...ids].sort());
  });
});

// ------------------------------------------------------------------------------------------------ PDF privacy

const quotation: ClientQuotation = {
  id: QUOTE, projectId: PROJECT, quotationNumber: "Q26-0001", versionNumber: 2, status: "sent", currency: "EUR",
  subtotal: "100.00", discountType: "percent", discountValue: "10", discount: "10.00", taxRate: "18", taxAmount: "16.20", total: "106.20",
  validUntil: "2026-12-31", notes: "Note", terms: null, sentAt: "2026-12-10T10:00:00Z", acceptedAt: null, rejectedAt: null, supersededAt: null,
  createdAt: "2026-12-09T10:00:00Z",
  items: [{ id: "i1", position: 0, description: "Cabinets", quantity: "1", unit: "pcs", unitPrice: "100.00", totalPrice: "100.00" }],
  responses: [], versions: [], manual: false,
};

describe("client quotation PDF", () => {
  it("copies customer-facing fields only", () => {
    const header = { company: { name: "Workshop", address: null, email: null, phone: null, tax_id: null }, customer: { name: "Jane Doe", city: "Prishtina", postal_code: "10000" }, project: { name: "Kitchen", code: "P26-0001", site_address: null } };
    const doc = clientQuotationDocument(quotation, header);
    expect(doc.customer.addressLines).toEqual(["10000 Prishtina"]);
    expect(doc.totals).toMatchObject({ subtotal: "100.00", discount: "10.00", total: "106.20", discountLabel: "Discount (10 %)" });
    expect(doc.quotation.approvedBy).toBeNull();
    const text = JSON.stringify(doc);
    for (const secret of ["cost", "margin", "internal", "pricing"]) expect(text.toLowerCase()).not.toContain(secret);
  });

  it("refuses incomplete prices", () => {
    expect(() => clientQuotationDocument({ ...quotation, items: [{ ...quotation.items[0], unitPrice: null }] }, {})).toThrow(IncompletePricingError);
  });
});

// ------------------------------------------------------------------------------------------------ client actions

describe("client actions", () => {
  it("reject staff and signed-out users without touching the database", async () => {
    const { rpc, from } = mockSupabase();
    session.getCurrentUser.mockResolvedValue(employee);
    expect(await decideDesign({ reviewId: REVIEW, decision: "approved" }, PROJECT)).toMatchObject({ ok: false });
    expect(await respondToQuotation({ quotationId: QUOTE, response: "accepted" }, PROJECT)).toMatchObject({ ok: false });
    session.getCurrentUser.mockResolvedValue(null);
    expect(await acceptInvitation(generateInvitationToken())).toMatchObject({ ok: false, error: expect.stringMatching(/Hyni në llogari/) });
    expect(rpc).not.toHaveBeenCalled();
    expect(from).not.toHaveBeenCalled();
  });

  it("decide only for themselves: an on-behalf id from the browser is never forwarded", async () => {
    const { rpc } = mockSupabase();
    session.getCurrentUser.mockResolvedValue(client);
    const result = await decideDesign({ reviewId: REVIEW, decision: "approved", comment: "Great", signature: "M1 2 L3 4", onBehalfOf: CLIENT_ID }, PROJECT);
    expect(result).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith("decide_design_review", { p_review_id: REVIEW, p_decision: "approved", p_comment: "Great", p_signature: "M1 2 L3 4" });
  });

  it("do not approve without a signature", async () => {
    const { rpc } = mockSupabase();
    session.getCurrentUser.mockResolvedValue(client);
    expect(await decideDesign({ reviewId: REVIEW, decision: "approved" }, PROJECT)).toMatchObject({ ok: false });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("show the database reason when a version is no longer open", async () => {
    mockSupabase({ error: { code: "55000", message: "This design version is no longer awaiting a decision" } });
    session.getCurrentUser.mockResolvedValue(client);
    expect(await decideDesign({ reviewId: REVIEW, decision: "approved", signature: "M1 2 L3 4" }, PROJECT)).toEqual({ ok: false, error: "Ky version i dizajnit nuk pret më vendim." });
  });

  it("submit change requests with the session user as author and the image under the project folder", async () => {
    const { calls, uploads } = mockSupabase();
    session.getCurrentUser.mockResolvedValue(client);
    const form = new FormData();
    form.set("projectId", PROJECT);
    form.set("designReviewId", REVIEW);
    form.set("category", "colors");
    form.set("title", "Darker fronts");
    form.set("description", "Anthracite please");
    form.set("image", new File([new Uint8Array([1, 2, 3])], "ref.png", { type: "image/png" }));
    const result = await submitChangeRequest(form);
    expect(result).toEqual({ ok: true, id: "new-id" });
    expect(uploads[0].path).toMatch(new RegExp(`^${PROJECT}/[0-9a-f-]{36}\\.png$`));
    const insert = calls.find((c) => c.table === "change_requests" && c.op === "insert");
    expect(insert?.row).toMatchObject({ project_id: PROJECT, design_review_id: REVIEW, category: "colors", created_by: CLIENT_ID, reference_image_path: uploads[0].path });
    expect(insert?.row).not.toHaveProperty("status");
  });

  it("refuse unsupported images before uploading", async () => {
    const { uploads, calls } = mockSupabase();
    session.getCurrentUser.mockResolvedValue(client);
    const form = new FormData();
    form.set("projectId", PROJECT);
    form.set("category", "other");
    form.set("title", "x");
    form.set("description", "y");
    form.set("image", new File(["<svg/>"], "x.svg", { type: "image/svg+xml" }));
    expect(await submitChangeRequest(form)).toMatchObject({ ok: false });
    expect(uploads).toHaveLength(0);
    expect(calls).toHaveLength(0);
  });

  it("reply only to requests waiting for the client", async () => {
    const { calls } = mockSupabase({ rows: [] });
    session.getCurrentUser.mockResolvedValue(client);
    expect(await replyToChangeRequest({ id: REQUEST, reply: "RAL 7016" }, PROJECT)).toMatchObject({ ok: false });
    expect(calls[0].filters).toContainEqual(["eq:status", "waiting_for_client"]);
  });

  it("accept invitations through the database function only", async () => {
    const { rpc } = mockSupabase({ rpcData: PROJECT });
    session.getCurrentUser.mockResolvedValue(roleless);
    const token = generateInvitationToken();
    expect(await acceptInvitation(token)).toEqual({ ok: true, projectId: PROJECT });
    expect(rpc).toHaveBeenCalledWith("accept_project_invitation", { p_token: token });
    expect(await acceptInvitation("bad token")).toMatchObject({ ok: false });
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("map expired / reused invitations to their message", async () => {
    mockSupabase({ error: { code: "22023", message: "This invitation was already used" } });
    session.getCurrentUser.mockResolvedValue(client);
    expect(await acceptInvitation(generateInvitationToken())).toEqual({ ok: false, error: "Kjo ftesë është përdorur tashmë." });
  });
});

// ------------------------------------------------------------------------------------------------ staff actions

describe("staff actions", () => {
  it("create invitations for admins only and store only the token hash", async () => {
    const { calls } = mockSupabase();
    session.getCurrentUser.mockResolvedValue(employee);
    expect(await createInvitation({ projectId: PROJECT, email: "jane@example.com", days: 7 })).toMatchObject({ ok: false });
    expect(calls).toHaveLength(0);

    session.getCurrentUser.mockResolvedValue(admin);
    const result = await createInvitation({ projectId: PROJECT, email: " Jane@Example.com ", days: 7 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const token = result.path.replace("/invite/", "");
    const row = calls.find((c) => c.table === "project_invitations")?.row as Record<string, string>;
    expect(row.email).toBe("jane@example.com");
    expect(row.token_hash).toBe(createHash("sha256").update(token).digest("hex"));
    expect(JSON.stringify(row)).not.toContain(token);
  });

  it("revoke only pending invitations", async () => {
    const { calls } = mockSupabase({ rows: [] });
    session.getCurrentUser.mockResolvedValue(admin);
    expect(await revokeInvitation(REQUEST, PROJECT)).toMatchObject({ ok: false });
    expect(calls[0].filters).toEqual(expect.arrayContaining([["is:accepted_at", null], ["is:revoked_at", null]]));
  });

  it("share only with active client accounts", async () => {
    const { calls } = mockSupabase({ maybeSingle: { id: "x", is_active: true, user_roles: [{ roles: { key: "employee" } }] } });
    session.getCurrentUser.mockResolvedValue(admin);
    expect(await shareProjectWithClient({ projectId: PROJECT, email: "staff@example.com" })).toMatchObject({ ok: false, error: expect.stringMatching(/ftesë/) });
    expect(calls.some((c) => c.table === "client_shares")).toBe(false);
  });

  it("publish through the database function", async () => {
    const { rpc } = mockSupabase({ rpcData: REVIEW });
    session.getCurrentUser.mockResolvedValue(employee);
    expect(await publishDesignReview({ projectId: PROJECT, quotationId: QUOTE, message: " New layout " })).toEqual({ ok: true, id: REVIEW });
    expect(rpc).toHaveBeenCalledWith("publish_design_review", { p_project_id: PROJECT, p_quotation_id: QUOTE, p_message: "New layout" });
  });

  it("refuse to publish a kitchen without cabinets", async () => {
    session.getCurrentUser.mockResolvedValue(employee);
    const kitchen = { maybeSingle: { project_type: "kitchen" }, rows: [{ id: ROOM, room_type: "kitchen" }] };
    const publish = async (opts: Parameters<typeof mockSupabase>[0]) => {
      const { rpc } = mockSupabase({ rpcData: REVIEW, ...opts });
      const result = await publishDesignReview({ projectId: PROJECT });
      expect(rpc).toHaveBeenCalledTimes(result.ok ? 1 : 0);
      return result;
    };
    const refused = { ok: false, error: STAFF_PORTAL.errors.noCabinets };
    expect(await publish({ ...kitchen, count: 0 })).toEqual(refused);
    expect(await publish({ ...kitchen, rows: [] })).toEqual(refused);
    expect(await publish({ ...kitchen, maybeSingle: { project_type: null }, count: 0 })).toEqual(refused);
    expect(await publish({ ...kitchen, count: 6 })).toEqual({ ok: true, id: REVIEW });
    const { calls } = mockSupabase({ ...kitchen, rows: [{ id: ROOM, room_type: "kitchen" }, { id: CAB, room_type: "bedroom" }], count: 0 });
    expect(await publishDesignReview({ projectId: PROJECT })).toEqual(refused);
    expect(calls.at(-1)?.filters).toContainEqual(["in:room_id", [ROOM]]);
    // A project that only starts with a kitchen may be about its other rooms.
    const other = mockSupabase({ maybeSingle: { project_type: "custom_furniture" }, rows: [{ id: ROOM, room_type: "kitchen" }, { id: CAB, room_type: "bedroom" }], count: 4, rpcData: REVIEW });
    expect(await publishDesignReview({ projectId: PROJECT })).toEqual({ ok: true, id: REVIEW });
    expect(other.calls.find((c) => c.filters.some(([k]) => k === "in:room_id"))?.filters).toContainEqual(["in:room_id", [ROOM, CAB]]);
    expect(await publish({ maybeSingle: { project_type: "wardrobe" }, rows: [{ id: ROOM, room_type: "bedroom" }], count: 0 })).toEqual({ ok: true, id: REVIEW });
  });

  it("record decisions on behalf of a named client only", async () => {
    const { rpc } = mockSupabase();
    session.getCurrentUser.mockResolvedValue(employee);
    expect(await recordDecisionForClient({ reviewId: REVIEW, decision: "approved" }, PROJECT)).toMatchObject({ ok: false });
    expect(rpc).not.toHaveBeenCalled();
    expect(await recordDecisionForClient({ reviewId: REVIEW, decision: "approved", onBehalfOf: CLIENT_ID }, PROJECT)).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith("decide_design_review", expect.objectContaining({ p_on_behalf_of: CLIENT_ID }));
  });

  it("refuse clients on staff actions", async () => {
    const { rpc, calls } = mockSupabase();
    session.getCurrentUser.mockResolvedValue(client);
    expect(await publishDesignReview({ projectId: PROJECT })).toMatchObject({ ok: false });
    expect(await updateChangeRequest({ id: REQUEST, status: "resolved" }, PROJECT)).toMatchObject({ ok: false });
    expect(rpc).not.toHaveBeenCalled();
    expect(calls).toHaveLength(0);
  });

  it("update change requests scoped to the project", async () => {
    const { calls } = mockSupabase();
    session.getCurrentUser.mockResolvedValue(employee);
    expect(await updateChangeRequest({ id: REQUEST, status: "waiting_for_client", response: "Which shade?" }, PROJECT)).toEqual({ ok: true });
    expect(calls[0]).toMatchObject({ table: "change_requests", op: "update", row: { status: "waiting_for_client", response: "Which shade?", resolved_in_review_id: null } });
    expect(calls[0].filters).toContainEqual(["eq:project_id", PROJECT]);
  });
});

// ------------------------------------------------------------------------------------------------ notifications

describe("notification actions", () => {
  it("mark all read only for the signed-in user", async () => {
    const { calls } = mockSupabase();
    session.getCurrentUser.mockResolvedValue(client);
    expect(await markAllNotificationsRead()).toEqual({ ok: true });
    expect(calls[0].filters).toEqual(expect.arrayContaining([["eq:user_id", CLIENT_ID], ["is:read_at", null]]));
    expect(Object.keys(calls[0].row as object)).toEqual(["read_at"]);
  });

  it("toggle read state and validate ids", async () => {
    const { calls } = mockSupabase();
    session.getCurrentUser.mockResolvedValue(client);
    expect(await markNotificationRead("nope")).toMatchObject({ ok: false });
    expect(await markNotificationRead(REQUEST, false)).toEqual({ ok: true });
    expect(calls[0].row).toEqual({ read_at: null });
  });
});
