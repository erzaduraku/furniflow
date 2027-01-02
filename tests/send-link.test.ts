import { beforeEach, describe, expect, it, vi } from "vitest";

const user = vi.fn();
const claims = vi.fn();
const rpc = vi.fn();
const inserted = vi.fn();
const latestReview = vi.fn();
const getQuotation = vi.fn();
const quotationActions = { openProjectOffer: vi.fn(), previewIncludedLines: vi.fn(), saveQuotationDraft: vi.fn(), changeQuotationStatus: vi.fn(), setQuotationShared: vi.fn() };
const publishDesignReview = vi.fn();
const freshness = vi.fn();
const blocker = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: user }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getClaims: claims },
    rpc,
    from: (table: string) =>
      table === "project_links"
        ? { insert: (row: unknown) => (inserted(row), { select: () => ({ single: async () => ({ data: { id: "link-1" }, error: null }) }) }) }
        : { select: () => ({ eq: () => ({ order: () => ({ limit: () => ({ maybeSingle: latestReview }) }) }) }) },
  }),
}));
vi.mock("@/features/quotations/actions/quotation-actions", () => quotationActions);
vi.mock("@/features/manufacturing/queries/freshness", () => ({ getSnapshotFreshness: freshness }));
vi.mock("@/features/quotations/queries/quotation-queries", () => ({ getQuotation, getWorkshopSettings: vi.fn(async () => null), defaultPricingConfig: vi.fn() }));
vi.mock("@/features/portal/actions/client-management-actions", () => ({ publishDesignReview }));
vi.mock("@/features/portal/queries/publishable", () => ({ publishBlocker: blocker }));

const { openClientLink } = await import("@/features/portal/actions/link-actions");
const { prepareClientLink } = await import("@/features/portal/actions/send-actions");
const { channelHref, linkExpiry, phoneDigits } = await import("@/features/portal/send");
const { includedRow } = await import("@/features/quotations/manual");
const { TERMS } = await import("@/lib/i18n/terms");
const { isPublicPath } = await import("@/lib/auth/routes");

const ID = "11111111-1111-4111-8111-111111111111";
const TOKEN = "a".repeat(43);
const admin = { isActive: true, roles: ["admin"] };
const total = (unitPrice: string | null) => ({ id: "t", sourceReference: "manual:total", unitPrice });
const quotation = (over: Record<string, unknown> = {}) => ({ id: "q", project: { id: ID }, status: "draft", updatedAt: "v1", sharedWithClient: false, manufacturingSnapshotId: "snap", items: [total("4850")], internal: {}, ...over });

beforeEach(() => {
  vi.clearAllMocks();
  user.mockResolvedValue(admin);
  claims.mockResolvedValue({ data: { claims: { sub: "u" } } });
  rpc.mockResolvedValue({ data: [{ design_changed: false }], error: null });
  latestReview.mockResolvedValue({ data: null, error: null });
  getQuotation.mockResolvedValue(quotation());
  quotationActions.openProjectOffer.mockResolvedValue({ ok: true, id: "q" });
  quotationActions.previewIncludedLines.mockResolvedValue({ ok: true, snapshotId: "snap", items: [] });
  quotationActions.saveQuotationDraft.mockResolvedValue({ ok: true, updatedAt: "v2" });
  quotationActions.changeQuotationStatus.mockResolvedValue({ ok: true });
  quotationActions.setQuotationShared.mockResolvedValue({ ok: true });
  publishDesignReview.mockResolvedValue({ ok: true, id: "r" });
  freshness.mockResolvedValue({ current: true });
  blocker.mockResolvedValue(null);
});

describe("the link helpers", () => {
  it("writes phone numbers with the country code", () => {
    expect(phoneDigits("+383 44 000 000")).toBe("38344000000");
    expect(phoneDigits("044/000-000")).toBe("38344000000");
    expect(phoneDigits("0041 79 000")).toBe("4179000");
  });

  it("opens the sender's app with the message", () => {
    expect(channelHref("whatsapp", "044 000 000", "a b")).toBe("https://wa.me/38344000000?text=a%20b");
    expect(channelHref("sms", "", "x")).toBe("sms:?&body=x");
    expect(channelHref("viber", "", "x")).toBe("viber://forward?text=x");
  });

  it("expires just inside 7 days and is reachable without a session", () => {
    const now = new Date("2027-01-01T00:00:00Z");
    expect(new Date(linkExpiry(now)).getTime() - now.getTime()).toBeLessThan(7 * 86_400_000);
    expect(isPublicPath(`/k/${TOKEN}`)).toBe(true);
    expect(isPublicPath("/kalendari")).toBe(false);
  });

  it("puts every included line in one of the offer's rows", () => {
    expect(includedRow(`${TERMS.countertop}: Evora`)).toBe("countertop");
    expect(includedRow(`${TERMS.hinges}: Blum`)).toBe("hardware");
    expect(includedRow("Kabinete: 11")).toBe("cabinets");
  });
});

describe("openClientLink", () => {
  it("asks a phone to sign in only for a link that works", async () => {
    claims.mockResolvedValue({ data: null });
    rpc.mockResolvedValueOnce({ data: false, error: null });
    expect(await openClientLink(TOKEN)).toEqual({ ok: false, reason: "dead" });
    rpc.mockResolvedValueOnce({ data: true, error: null });
    expect(await openClientLink(TOKEN)).toEqual({ ok: false, reason: "signin" });
  });

  it("leaves a staff session and the link alone", async () => {
    expect(await openClientLink(TOKEN)).toEqual({ ok: false, reason: "staff" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("opens the project, or says the link is dead", async () => {
    user.mockResolvedValue({ isActive: true, roles: [] });
    rpc.mockResolvedValueOnce({ data: ID, error: null });
    expect(await openClientLink(TOKEN)).toEqual({ ok: true, projectId: ID });
    rpc.mockResolvedValueOnce({ data: null, error: { code: "P0002" } });
    expect(await openClientLink(TOKEN)).toEqual({ ok: false, reason: "dead" });
  });
});

describe("prepareClientLink", () => {
  it("is for admins only", async () => {
    user.mockResolvedValue({ isActive: true, roles: ["employee"] });
    expect((await prepareClientLink({ projectId: ID })).ok).toBe(false);
    expect(quotationActions.openProjectOffer).not.toHaveBeenCalled();
  });

  it("sends, shares, publishes and makes a link", async () => {
    const result = await prepareClientLink({ projectId: ID });
    expect(result).toMatchObject({ ok: true, linkId: "link-1" });
    expect(quotationActions.saveQuotationDraft).not.toHaveBeenCalled();
    expect(quotationActions.changeQuotationStatus).toHaveBeenCalledWith("q", "v1", "sent");
    expect(quotationActions.setQuotationShared).toHaveBeenCalledWith("q", true);
    expect(publishDesignReview).toHaveBeenCalledWith({ projectId: ID, quotationId: "q" });
    expect(inserted).toHaveBeenCalledWith(expect.objectContaining({ project_id: ID, token_hash: expect.stringMatching(/^[0-9a-f]{64}$/) }));
  });

  it("makes no second offer or version when pressed again", async () => {
    getQuotation.mockResolvedValue(quotation({ status: "sent", sharedWithClient: true }));
    latestReview.mockResolvedValue({ data: { quotation_id: "q" }, error: null });
    expect((await prepareClientLink({ projectId: ID })).ok).toBe(true);
    expect(quotationActions.changeQuotationStatus).not.toHaveBeenCalled();
    expect(publishDesignReview).not.toHaveBeenCalled();
    expect(inserted).toHaveBeenCalledTimes(1);
  });

  it("does not send an old price with a changed design", async () => {
    getQuotation.mockResolvedValue(quotation({ status: "sent", sharedWithClient: true }));
    freshness.mockResolvedValue({ current: false });
    expect(await prepareClientLink({ projectId: ID })).toMatchObject({ ok: false });
    expect(publishDesignReview).not.toHaveBeenCalled();
    expect(inserted).not.toHaveBeenCalled();
  });

  it("does not mark the offer sent when the design cannot be published", async () => {
    blocker.mockResolvedValue("Kuzhina nuk ka kabinete.");
    expect(await prepareClientLink({ projectId: ID })).toEqual({ ok: false, error: "Versioni i dizajnit: Kuzhina nuk ka kabinete." });
    expect(quotationActions.changeQuotationStatus).not.toHaveBeenCalled();
    expect(inserted).not.toHaveBeenCalled();
  });

  it("sends a new link for a published offer even after the catalog changed, but not for an expired one", async () => {
    const sent = { status: "sent", sharedWithClient: true };
    getQuotation.mockResolvedValue(quotation(sent));
    latestReview.mockResolvedValue({ data: { quotation_id: "q" }, error: null });
    freshness.mockResolvedValue({ current: false });
    expect((await prepareClientLink({ projectId: ID, quotationId: ID })).ok).toBe(true);
    expect(quotationActions.openProjectOffer).not.toHaveBeenCalled();
    getQuotation.mockResolvedValue(quotation({ ...sent, validUntil: "2000-01-01" }));
    expect((await prepareClientLink({ projectId: ID })).ok).toBe(false);
    expect(inserted).toHaveBeenCalledTimes(1);
  });

  it("needs a total, and stops at the step that fails", async () => {
    getQuotation.mockResolvedValue(quotation({ items: [total(null)] }));
    expect(await prepareClientLink({ projectId: ID })).toMatchObject({ ok: false });
    expect(quotationActions.changeQuotationStatus).not.toHaveBeenCalled();
    expect((await prepareClientLink({ projectId: ID, total: "4850,50" })).ok).toBe(true);
    expect(quotationActions.saveQuotationDraft.mock.calls[0][2].items[0].unitPrice).toBe("4850.50");

    quotationActions.changeQuotationStatus.mockResolvedValue({ ok: false, error: "E vjetruar." });
    getQuotation.mockResolvedValue(quotation());
    inserted.mockClear();
    const failed = await prepareClientLink({ projectId: ID });
    expect(failed).toEqual({ ok: false, error: "Shënimi si e dërguar: E vjetruar." });
    expect(inserted).not.toHaveBeenCalled();
  });
});
