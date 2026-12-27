import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const nav = vi.hoisted(() => ({ notFound: vi.fn(() => { throw new Error("NOT_FOUND"); }) }));
vi.mock("next/navigation", () => nav);
const session = vi.hoisted(() => ({ requireUser: vi.fn() }));
vi.mock("@/lib/auth/session", () => session);
const supabaseServer = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => supabaseServer);

import { describeKitchen, familyName, filmMaterials, serviceLines } from "@/features/portal/facts";
import { kitchenFront } from "@/features/portal/front-view";
import { portalHref } from "@/features/portal/links";
import { noteTitle, pinFromTap, pinInBox, sendInOrder } from "@/features/portal/pins";
import { listPortalProjects, loadPortalProject, whoseKitchen } from "@/features/portal/queries/screen-queries";
import { projectStep, projectSteps } from "@/features/portal/steps";
import { currentOffer, shownReview } from "@/features/portal/versions";
import { newCabinet } from "@/features/furniture/layout/ops";
import { PREVIEW_CATALOG } from "@/features/furniture/materials/catalog";

import { kitchenRoom } from "./helpers/kitchen-room";

describe("a request pinned on the picture", () => {
  const box = { width: 390, height: 420 };
  const image = { width: 720, height: 1280 };

  it("keeps its place on a cropped picture", () => {
    const pin = pinFromTap({ x: 100, y: 200 }, box, image)!;
    const back = pinInBox(pin, box, image);
    expect(back.left).toBeCloseTo(100, 0);
    expect(back.top).toBeCloseTo(200, 0);
    expect(pinFromTap({ x: 195, y: 210 }, box, image)).toEqual({ x: 0.5, y: 0.5 });
  });

  it("carries the stop's name in the title", () => {
    expect(noteTitle("Doreza të zeza\nedhe lart", "Te tavolina")).toBe("Te tavolina · Doreza të zeza");
    expect(noteTitle("Doreza të zeza", null)).toBe("Doreza të zeza");
    expect(noteTitle("a".repeat(500), "Banaku dhe dorezat").length).toBeLessThanOrEqual(200);
  });
});

describe("sending several requests", () => {
  it("sends each once, in order", async () => {
    const out: string[] = [];
    expect(await sendInOrder(["a", "b", "c"], async (n) => !!out.push(n))).toEqual([]);
    expect(out).toEqual(["a", "b", "c"]);
  });

  it("keeps the failed one and the rest, never what already went out", async () => {
    expect(await sendInOrder(["a", "b", "c"], async (n) => n !== "b")).toEqual(["b", "c"]);
    const broken = async (n: string) => {
      if (n === "c") throw new Error("offline");
      return true;
    };
    expect(await sendInOrder(["a", "b", "c"], broken)).toEqual(["c"]);
  });
});

describe("a client's project", () => {
  const ID = "11111111-1111-4111-8111-111111111111";
  const answer = (rows: Record<string, unknown[]>) => {
    const rpc = vi.fn(async () => ({ data: null, error: null }));
    const from = vi.fn((table: string) => {
      const data = rows[table] ?? [];
      const chain: Record<string, unknown> = {};
      for (const m of ["select", "eq", "is", "in", "order", "limit"]) chain[m] = () => chain;
      chain.maybeSingle = async () => ({ data: data[0] ?? null, error: null });
      chain.then = (resolve: (v: unknown) => void) => resolve({ data, error: null });
      return chain;
    });
    supabaseServer.createClient.mockResolvedValue({ from, rpc });
    return { from, rpc };
  };

  beforeEach(() => {
    vi.clearAllMocks();
    session.requireUser.mockResolvedValue({ id: "c1", fullName: "Arben Krasniqi", roles: ["client"] });
  });

  it("is not found when it is not shared, or the address is not a project", async () => {
    const { from } = answer({});
    await expect(loadPortalProject(ID)).rejects.toThrow("NOT_FOUND");
    expect(session.requireUser).toHaveBeenCalledWith(["client"]);
    from.mockClear();
    await expect(loadPortalProject("../x")).rejects.toThrow("NOT_FOUND");
    expect(from).not.toHaveBeenCalled();
  });

  it("opens without a design and without an offer", async () => {
    const { rpc } = answer({ projects: [{ id: ID, name: "Kuzhina Dardania", status: "designing" }] });
    const project = await loadPortalProject(ID);
    expect(project).toMatchObject({ review: null, offer: null, contact: { workshop: null, phone: null, family: "Familja Krasniqi" } });
    expect(whoseKitchen(project, null)).toBe("Familja Krasniqi");
    expect(rpc).not.toHaveBeenCalled();
    expect(await listPortalProjects()).toMatchObject([{ review: null, room: null, offer: null, descriptions: [], materials: [] }]);
  });

  it("asks for clients only, also for the list", async () => {
    answer({});
    expect(await listPortalProjects()).toEqual([]);
    expect(session.requireUser).toHaveBeenCalledWith(["client"]);
  });
});

describe("Ku jemi", () => {
  const review = (status: string) => ({ status });
  const none = { reviews: [], appointments: [] };

  it("follows the project from the measurement to the installation", () => {
    expect(projectStep({ status: "draft", reviews: [], appointments: [{ kind: "measurement", status: "scheduled" }] })).toBe(0);
    expect(projectStep({ status: "designing", ...none })).toBe(1);
    expect(projectStep({ status: "designing", reviews: [review("awaiting_approval")], appointments: [] })).toBe(2);
    expect(projectStep({ status: "designing", reviews: [review("changes_requested")], appointments: [] })).toBe(1);
    expect(projectStep({ status: "waiting_for_client_approval", reviews: [review("superseded"), review("approved")], appointments: [] })).toBe(3);
    expect(projectStep({ status: "in_production", ...none })).toBe(3);
    expect(projectStep({ status: "ready_for_installation", ...none })).toBe(4);
    expect(projectSteps(projectStep({ status: "completed", ...none })).every((s) => s.state === "done")).toBe(true);
  });
});

describe("what the client is shown", () => {
  it("is the newest version that was not withdrawn, with its own offer while that counts", () => {
    const reviews = [
      { id: "3", status: "superseded", quotationId: null },
      { id: "2", status: "approved", quotationId: "old" },
    ];
    expect(shownReview(reviews)?.id).toBe("2");
    expect(shownReview([])).toBeNull();
    expect(shownReview(reviews.slice(0, 1))).toBeNull();
    const offers = [
      { id: "new", supersededAt: null },
      { id: "old", supersededAt: "2026-12-01" },
    ];
    expect(currentOffer(offers, { quotationId: "old" })?.id).toBe("new");
    expect(currentOffer(offers.slice(1), { quotationId: "old" })?.id).toBe("old");
    expect(currentOffer(offers, { quotationId: "new" })?.id).toBe("new");
  });

  it("names the kitchen, the family and the services, never a price", () => {
    const [front] = PREVIEW_CATALOG.materials;
    const room = kitchenRoom(3200, 2450);
    const text = describeKitchen(room, { projectId: "p", roomId: room.id, cabinets: [newCabinet("base_drawer", crypto.randomUUID(), "Sirtarët", { xMm: 0, yMm: 0 })], countertops: [], materialDefaults: { front: front.id } }, PREVIEW_CATALOG);
    expect(text).toMatch(/^Kuzhinë/);
    expect(text).toContain(`frontet ${front.name}`);
    const film = filmMaterials([["Kështu e sheh kuzhinën kur hyn në dhomë.", "Forma L · 3.20 × 2.45 m"], ["Frontet: Arra"], ["Banaku: Evora Marvel, 4.25 m", "Pa doreza: sirtarët hapen me profil gola"], ["Frontet: Arra"]]);
    expect(film).toEqual(["Frontet: Arra", "Banaku: Evora Marvel, 4.25 m", "Pa doreza: sirtarët hapen me profil gola"]);
    expect(describeKitchen(room, { projectId: "p", roomId: room.id, cabinets: [], countertops: [] }, PREVIEW_CATALOG, film)).toMatch(/· Frontet: Arra · Banaku: Evora Marvel, 4\.25 m · /);
    expect(serviceLines(["Montimi dhe transporti", "Kuti 60", "Montimi dhe transporti"])).toEqual(["Montimi dhe transporti"]);
    expect(familyName({ name: "Arben Krasniqi" })).toBe("Familja Krasniqi");
    expect(familyName({ name: "Arben Krasniqi", company_name: "Krasniqi sh.p.k." })).toBe("Krasniqi sh.p.k.");
    expect(familyName({})).toBeNull();
  });

  it("keeps the stop in the address and drops empty values", () => {
    expect(portalHref("p1", "shenim", { ndalesa: "counter" })).toBe("/portal/projects/p1/shenim?ndalesa=counter");
    expect(portalHref("p1", "ec-brenda", { ndalesa: undefined })).toBe("/portal/projects/p1/ec-brenda");
  });
});

describe("the kitchen from the front", () => {
  const room = kitchenRoom(3200, 2450);
  const cabinet = (type: Parameters<typeof newCabinet>[0], xMm: number, elevationMm?: number) => newCabinet(type, crypto.randomUUID(), type, { xMm, yMm: 0, ...(elevationMm === undefined ? {} : { elevationMm }) });
  const draw = (cabinets: ReturnType<typeof cabinet>[]) => kitchenFront(room, { projectId: "p", roomId: room.id, cabinets, countertops: [] });

  it("draws every box of the wall where it stands, with the window", () => {
    const front = draw([cabinet("base_drawer", 0), cabinet("base_double_door", 600)])!;
    expect(front.units.map((u) => [u.kind, u.x])).toEqual([["drawer", 0], ["door", 600]]);
    // They stand on the floor: y runs down from it.
    for (const u of front.units) expect(u.y + u.height).toBeCloseTo(0);
    expect(front.openings).toMatchObject([{ window: true, x: 1000, width: 1200, y: -2200 }]);
  });

  it("keeps every box inside the picture", () => {
    const { view, floor, units } = draw([cabinet("base_drawer", 0), cabinet("tall_pantry", 600)])!;
    for (const u of units) {
      expect(u.x).toBeGreaterThan(view.x);
      expect(u.x + u.width).toBeLessThan(view.x + view.width);
      expect(u.y).toBeGreaterThan(view.y);
    }
    expect(view.y + view.height).toBeCloseTo(floor);
    expect(view.width / view.height).toBeCloseTo(1.7);
  });

  it("is not drawn without cabinets", () => {
    expect(draw([])).toBeNull();
  });
});
