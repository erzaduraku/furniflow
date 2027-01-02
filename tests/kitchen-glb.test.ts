import { readFileSync } from "node:fs";
import { join } from "node:path";

import { act, createRoot, extend } from "@react-three/fiber";
import { createElement as h } from "react";
import { Box3, BoxGeometry, BufferAttribute, Group, LineSegments, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Texture, Vector3, type Object3D } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { beforeAll, describe, expect, it, vi } from "vitest";

const models = vi.hoisted(() => new Map<string, unknown>());
vi.mock("@react-three/drei", () => ({
  useGLTF: Object.assign((url: string) => ({ scene: models.get(url) }), { clear: () => undefined }),
  useProgress: { getState: () => ({ active: false }) },
}));

import { useLayoutEditor } from "@/features/furniture/editor/layout-store";
import { roomContext } from "@/features/furniture/layout/collision";
import { countertopBox, generateCached } from "@/features/furniture/layout/placement";
import type { LayoutDocument } from "@/features/furniture/layout/types";
import { PREVIEW_CATALOG } from "@/features/furniture/materials/catalog";
import { OBJECT_CATALOG } from "@/features/furniture/objects/catalog";
import ExportScene, { type ExportResult } from "@/features/kitchen/components/export-scene";
import { buildFileScene, fileNames, glbFilename } from "@/features/kitchen/glb";
import { SceneResourcesProvider } from "@/features/rooms/components/viewer3d/scene-resources";
import { buildRoomModel } from "@/features/rooms/three/room-model";
import type { RoomDocument } from "@/features/rooms/types";
import { fitTemplateToRoom } from "@/lib/kitchen/fit";
import { isFillerItem } from "@/lib/kitchen/units";
import { templateById } from "@/lib/templates";

import { idFactory, kitchenRoom } from "./helpers/kitchen-room";

/** Images need a browser: here only the colours. */
const CATALOG = { ...PREVIEW_CATALOG, materials: PREVIEW_CATALOG.materials.map((m) => ({ ...m, textureUrl: null })) };

/** What the exporter uses of the browser. */
class NodeFileReader {
  result: ArrayBuffer | null = null;
  onloadend: (() => void) | null = null;
  readAsArrayBuffer(blob: Blob) {
    void blob.arrayBuffer().then((data) => {
      this.result = data;
      this.onloadend?.();
    });
  }
}

const parse = (data: ArrayBuffer) => new GLTFLoader().parseAsync(data, "");
const mm = (metres: number) => Math.round(metres * 10_000) / 10;
const sizeMm = (o: Object3D) => new Box3().setFromObject(o, true).getSize(new Vector3()).toArray().map(mm);

type Json = { nodes: { name?: string; scale?: number[] }[]; extensionsUsed?: string[]; extensionsRequired?: string[] };

async function exportKitchen(room: RoomDocument, layout: LayoutDocument) {
  useLayoutEditor.setState({ room: roomContext(room), doc: layout, catalog: CATALOG });
  const gl = { render: () => undefined, setSize: () => undefined, setPixelRatio: () => undefined, shadowMap: {}, xr: { addEventListener: () => undefined, removeEventListener: () => undefined }, dispose: () => undefined, forceContextLoss: () => undefined, renderLists: { dispose: () => undefined } };
  const root = createRoot({ addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement);
  await root.configure({ gl: (() => gl) as never, size: { width: 100, height: 100, top: 0, left: 0 }, frameloop: "never" });
  const { promise, resolve, reject } = Promise.withResolvers<ExportResult>();
  await act(async () => root.render(h(SceneResourcesProvider, null, h(ExportScene, { onDone: resolve, onError: reject }))));
  const result = await promise;
  await act(async () => root.unmount());
  const data = await result.blob.arrayBuffer();
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, new DataView(data).getUint32(12, true)))) as Json;
  const { scene } = await parse(data);
  scene.updateMatrixWorld(true);
  return { result, json, scene };
}

const group = (scene: Object3D, name: string) => scene.children.find((o) => o.userData.name === name || o.name === name)!;

beforeAll(async () => {
  extend({ Group, Mesh, LineSegments });
  vi.stubGlobal("FileReader", NodeFileReader);
  // The loader reads textures through it; they are left out here.
  vi.stubGlobal("self", globalThis);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  for (const { glb } of OBJECT_CATALOG) {
    const file = readFileSync(join(process.cwd(), "public", glb));
    models.set(glb, (await parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer)).scene);
  }
});

describe("the kitchen as a .glb", () => {
  const room = kitchenRoom(4200, 3600, { sill: 900 });

  for (const id of ["l-arra-bardhe", "ishull-gjelber"]) {
    it(`${id}: every cabinet is in the file, in its real size and place`, async () => {
      const fitted = fitTemplateToRoom(templateById(id)!, room, { makeId: idFactory() });
      if (!fitted.ok) throw new Error(fitted.reason);
      const { layout } = fitted;
      const { result, json, scene } = await exportKitchen(room, layout);
      expect(result).toMatchObject({ missingCabinets: [], missingTextures: false });

      const names = fileNames(room, layout);
      const kitchen = group(scene, "Kuzhina");
      expect(kitchen.children).toHaveLength(layout.cabinets.length + layout.countertops.length + (layout.objects ?? []).length);
      const written = json.nodes.map((n) => n.name);
      layout.cabinets.forEach((c, i) => {
        const cabinet = kitchen.children[i];
        const title = names.get(`cabinet:${c.id}`)!;
        expect(written).toContain(title);
        expect(title).toMatch(/\d mm$/);
        expect(cabinet.userData.name ?? cabinet.name).toBe(title);
        expect(cabinet.children.length).toBeGreaterThan(0);
        expect(mm(cabinet.position.x)).toBeCloseTo(c.placement.xMm, 0);
        expect(mm(cabinet.position.y)).toBeCloseTo(c.placement.elevationMm, 0);
        expect(mm(cabinet.position.z)).toBeCloseTo(c.placement.yMm, 0);
        const own = cabinet.clone();
        own.position.set(0, 0, 0);
        own.quaternion.identity();
        const generated = generateCached(c.config, layout.materialDefaults);
        if (!generated.ok) throw new Error(c.name);
        const { parts, dimensions } = generated.cabinet;
        const span = (k: "x" | "y" | "z") => Math.max(...parts.map((p) => p.position[k] + p.size[k])) - Math.min(...parts.map((p) => p.position[k]));
        const size = sizeMm(own);
        [span("x"), span("y"), span("z")].forEach((real, k) => expect(size[k]).toBeCloseTo(real, 0));
        expect(cabinet.children).toHaveLength(parts.length);
        // A filler hangs above the plinth, so only its width fills its box.
        // The front of a dishwasher leaves the gap of a door on both sides.
        if (c.config.filler?.kind !== "dishwasher") expect(size[0]).toBeCloseTo(c.config.width, 0);
        if (!isFillerItem(c)) expect(size[1]).toBeCloseTo(dimensions.external.height, 0);
      });
      layout.countertops.forEach((t, i) => {
        const top = kitchen.children[layout.cabinets.length + i].clone();
        top.position.set(0, 0, 0);
        top.quaternion.identity();
        const box = countertopBox(t);
        expect(sizeMm(top)).toEqual([box.widthMm, t.thicknessMm, box.depthMm]);
      });
      expect(json.extensionsRequired).toBeUndefined();
      expect(json.extensionsUsed).toBeUndefined();
      expect(json.nodes.filter((n) => n.scale?.some((v) => Math.abs(v - 1) > 1e-6))).toEqual([]);
    });
  }

  it("holds the whole room, with every wall and no lines or helpers", async () => {
    const fitted = fitTemplateToRoom(templateById("l-arra-bardhe")!, room, { makeId: idFactory() });
    if (!fitted.ok) throw new Error(fitted.reason);
    const { scene } = await exportKitchen(room, fitted.layout);
    const model = buildRoomModel(room);
    if (!model.ok) throw new Error("room");
    const { outerBounds: b } = model.model;
    const walls = new Group();
    for (const o of [...group(scene, "Dhoma").children]) if (/^Muri/.test(o.name)) walls.add(o.clone());
    expect(walls.children).toHaveLength(4);
    expect(sizeMm(walls)).toEqual([b.maxX - b.minX, 2600, b.maxY - b.minY]);
    scene.traverse((o) => expect(["Group", "Mesh", "Object3D"]).toContain(o.type));
    expect(scene.children.map((o) => o.name)).toEqual(["Dhoma", "Kuzhina"]);
  });
});

describe("buildFileScene", () => {
  it("keeps colours and textures, with the repeat written into the points, and drops outlines", () => {
    const map = new Texture({ width: 1, height: 1 });
    map.repeat.set(2, 3);
    const material = new MeshPhysicalMaterial({ color: "#336699", roughness: 0.3, map, clearcoat: 1 });
    const item = new Group();
    item.name = "cabinet:a";
    const mesh = new Mesh(new BoxGeometry(1, 1, 1), material);
    mesh.scale.set(0.6, 0.8, 0.5);
    item.add(mesh, new LineSegments());
    const { scene, items } = buildFileScene(new Group().add(item), new Map([["cabinet:a", "Dyer · 600 mm"]]));
    expect([...items]).toEqual(["cabinet:a"]);
    const cabinet = scene.children[1].children[0];
    expect(cabinet.name).toBe("Dyer · 600 mm");
    expect(cabinet.children).toHaveLength(1);
    expect(sizeMm(cabinet)).toEqual([600, 800, 500]);
    const out = cabinet.children[0] as Mesh<BoxGeometry, MeshStandardMaterial>;
    expect(out.material.color.getHexString()).toBe("336699");
    expect(out.material).not.toHaveProperty("clearcoat");
    expect(out.material.map!.source).toBe(map.source);
    expect(out.material.map!.repeat.toArray()).toEqual([1, 1]);
    const uv = Array.from((out.geometry.getAttribute("uv") as BufferAttribute).array);
    expect(Math.max(...uv.filter((_, i) => i % 2 === 0))).toBe(2);
    expect(Math.max(...uv.filter((_, i) => i % 2 === 1))).toBe(3);
    expect(map.repeat.toArray()).toEqual([2, 3]);
  });

  it("leaves out a texture that never arrived and says so", () => {
    const item = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial({ color: "#aa0000", map: new Texture() }));
    item.name = "floor";
    const { scene, missingTextures } = buildFileScene(new Group().add(item), new Map([["floor", "Dyshemeja"]]));
    expect(missingTextures).toBe(true);
    expect(((scene.children[0].children[0] as Mesh).material as MeshStandardMaterial).map).toBeNull();
  });

  it("writes compressed points as plain numbers", () => {
    const geometry = new BoxGeometry(1, 1, 1);
    const position = geometry.getAttribute("position");
    geometry.setAttribute("position", new BufferAttribute(Int16Array.from(position.array, (v) => Math.round(v * 32767)), 3, true));
    const item = new Mesh(geometry, new MeshStandardMaterial());
    item.name = "object:a";
    const { scene } = buildFileScene(new Group().add(item), new Map());
    const out = (scene.children[1].children[0] as Mesh).geometry.getAttribute("position") as BufferAttribute;
    expect(out.array).toBeInstanceOf(Float32Array);
    expect(sizeMm(scene)).toEqual([1000, 1000, 1000]);
  });
});

describe("glbFilename", () => {
  it("is the project's name and the date", () => {
    expect(glbFilename("Kuzhina Krasniqi – Pejë", new Date(2026, 11, 31))).toBe("kuzhina-krasniqi-peje_2026-12-31.glb");
    expect(glbFilename("…", new Date(2026, 0, 5))).toBe("furniflow_2026-01-05.glb");
  });
});
