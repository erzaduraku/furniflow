import { BufferAttribute, BufferGeometry, Group, Matrix4, Mesh, MeshStandardMaterial, Scene, Vector3, type InterleavedBufferAttribute, type Material, type Matrix3, type Object3D, type Texture } from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";

import { generateCached } from "@/features/furniture/layout/placement";
import type { LayoutDocument, PlacedCabinet } from "@/features/furniture/layout/types";
import { slug } from "@/features/furniture/visualization/screenshot";
import { OPENING_LABELS as OPENING_NAMES } from "@/features/rooms/labels";
import type { RoomDocument } from "@/features/rooms/types";
import { PART_NAMES } from "@/features/workshop/labels";
import { wallName } from "@/lib/kitchen/room-shapes";

import { ADJUST_LABELS, OPENING_LABELS, SKETCHUP_LABELS as L } from "./labels";

/*
 * The kitchen as a .glb for SketchUp, made from the objects of the 3D scene (metres, y up). The file uses plain glTF
 * without extensions, because importers skip or refuse what they do not know: sizes and texture repeats are written
 * into the geometry, and compressed models are written out as plain numbers.
 */

const ROOM_ITEM = /^(floor|ceiling)$|^(wall|opening|obstacle):/;
const KITCHEN_ITEM = /^(cabinet|countertop|object):/;
const TEXTURE_SLOTS = ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap", "emissiveMap"] as const;

/** "Dyer 60" → "Dyer · 600 mm"; a filler's name already ends with its width. */
function cabinetTitle({ name, config }: PlacedCabinet): string {
  if (/\d mm$/.test(name)) return name;
  const cm = ` ${config.width / 10}`;
  return ADJUST_LABELS.heading(name.endsWith(cm) ? name.slice(0, -cm.length) : name, config.width);
}

/** Albanian names of the scene's items ("cabinet:id") and of their parts ("cabinet:id/part:key"). */
export function fileNames(room: RoomDocument, layout: LayoutDocument): Map<string, string> {
  const names = new Map<string, string>([["floor", L.floor], ["ceiling", L.ceiling]]);
  for (const w of room.walls) names.set(`wall:${w.id}`, wallName(room.walls, w.id));
  for (const o of room.openings) {
    names.set(`opening:${o.id}`, `${OPENING_NAMES[o.type]} · ${o.widthMm} mm`);
    for (const key of ["leaf", "leaf-start", "leaf-end", "panel-a", "panel-b"]) names.set(`opening:${o.id}/${key}`, L.leaf);
    for (const key of ["jamb-start", "jamb-end", "head", "sill"]) names.set(`opening:${o.id}/${key}`, L.frame);
    names.set(`opening:${o.id}/glass`, L.glass);
  }
  for (const o of room.obstacles) names.set(`obstacle:${o.id}`, o.label || OPENING_LABELS.names[o.type]);
  for (const c of layout.cabinets) {
    names.set(`cabinet:${c.id}`, cabinetTitle(c));
    const result = generateCached(c.config, layout.materialDefaults);
    const parts = result.ok ? result.cabinet.parts : [];
    const seen = new Map<string, number>();
    for (const p of parts) {
      const n = (seen.get(p.type) ?? 0) + 1;
      seen.set(p.type, n);
      const name = p.type === "leg" ? L.leg : p.type === "handle" ? L.handle : PART_NAMES[p.type];
      names.set(`cabinet:${c.id}/part:${p.key}`, parts.filter((q) => q.type === p.type).length > 1 ? `${name} ${n}` : name);
    }
  }
  for (const t of layout.countertops) names.set(`countertop:${t.id}`, t.name);
  for (const o of layout.objects ?? []) names.set(`object:${o.id}`, o.name);
  return names;
}

const isMesh = (o: Object3D): o is Mesh => (o as Mesh).isMesh === true;

/** Plain numbers, also from compressed or interleaved data. */
function floats(a: BufferAttribute | InterleavedBufferAttribute): BufferAttribute {
  const out = new Float32Array(a.count * a.itemSize);
  for (let i = 0; i < out.length; i++) out[i] = a.getComponent(Math.floor(i / a.itemSize), i % a.itemSize);
  return new BufferAttribute(out, a.itemSize);
}

function fileGeometry(source: BufferGeometry, scale: Vector3, repeat: Matrix3 | null): BufferGeometry {
  const g = new BufferGeometry();
  for (const name of ["position", "normal", "uv", "uv1", "color"]) if (source.hasAttribute(name)) g.setAttribute(name, floats(source.getAttribute(name)));
  g.setIndex(source.index);
  for (const { start, count, materialIndex } of source.groups) g.addGroup(start, count, materialIndex);
  g.scale(scale.x, scale.y, scale.z);
  if (repeat) for (const name of ["uv", "uv1"]) if (g.hasAttribute(name)) (g.getAttribute(name) as BufferAttribute).applyMatrix3(repeat);
  return g;
}

type FileMaterial = { material: MeshStandardMaterial; repeat: Matrix3 | null; missing: boolean };

function fileMaterial(source: Material): FileMaterial {
  const material = new MeshStandardMaterial();
  if ("isMeshStandardMaterial" in source) material.copy(source as MeshStandardMaterial);
  else if ("color" in source) material.color.copy((source as MeshStandardMaterial).color);
  let repeat: Matrix3 | null = null;
  let missing = false;
  for (const slot of TEXTURE_SLOTS) {
    const texture: Texture | null = material[slot];
    if (!texture) continue;
    if (!texture.image) {
      material[slot] = null;
      missing = true;
      continue;
    }
    const plain = texture.clone();
    if (texture.repeat.x !== 1 || texture.repeat.y !== 1 || texture.offset.x !== 0 || texture.offset.y !== 0 || texture.rotation !== 0) {
      texture.updateMatrix();
      repeat ??= texture.matrix.clone();
      plain.repeat.set(1, 1);
      plain.offset.set(0, 0);
      plain.rotation = 0;
    }
    if (plain.userData.mimeType === "image/webp") plain.userData = { mimeType: "image/png" };
    material[slot] = plain;
  }
  return { material, repeat, missing };
}

export type FileScene = { scene: Scene; /** Scene names of everything in the file. */ items: Set<string>; missingTextures: boolean };

/** The room and the kitchen of a rendered scene as "Dhoma" and "Kuzhina": one group per item, its parts named inside. Lines and helpers stay out. */
export function buildFileScene(source: Object3D, names: Map<string, string>): FileScene {
  const materials = new Map<string, FileMaterial>();
  const geometries = new Map<string, BufferGeometry>();
  const items = new Set<string>();

  const materialOf = (m: Material) => {
    if (!materials.has(m.uuid)) materials.set(m.uuid, fileMaterial(m));
    return materials.get(m.uuid)!;
  };
  /** Copy of a mesh in the space `toLocal` leads to, with its scale written into the geometry. */
  const copyMesh = (mesh: Mesh, toLocal: Matrix4, name: string): Mesh => {
    const used = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map(materialOf);
    const copy = new Mesh();
    copy.name = name;
    copy.material = used.length === 1 ? used[0].material : used.map((u) => u.material);
    toLocal.clone().multiply(mesh.matrixWorld).decompose(copy.position, copy.quaternion, copy.scale);
    // A mirrored part keeps its scale: written into the points it would turn the faces inside out.
    const scale = Math.min(...copy.scale.toArray()) > 0 ? copy.scale.clone() : new Vector3(1, 1, 1);
    copy.scale.divide(scale);
    const { repeat } = used[0];
    const key = [mesh.geometry.uuid, ...scale.toArray().map((v) => v.toFixed(6)), ...(repeat?.elements ?? [])].join("|");
    if (!geometries.has(key)) geometries.set(key, fileGeometry(mesh.geometry, scale, repeat));
    copy.geometry = geometries.get(key)!;
    return copy;
  };
  const copyItem = (item: Object3D): Object3D | null => {
    const meshes: Mesh[] = [];
    item.traverse((o) => {
      if (isMesh(o)) meshes.push(o);
    });
    if (meshes.length === 0) return null;
    const name = names.get(item.name) ?? item.name;
    if (meshes.length === 1 && !item.name.startsWith("cabinet:")) return copyMesh(meshes[0], new Matrix4(), name);
    const group = new Group();
    group.name = name;
    item.matrixWorld.decompose(group.position, group.quaternion, new Vector3());
    group.updateMatrix();
    const toLocal = group.matrix.clone().invert();
    meshes.forEach((m, i) => group.add(copyMesh(m, toLocal, names.get(`${item.name}/${m.name || m.parent?.name}`) ?? L.part(i + 1))));
    return group;
  };

  source.updateMatrixWorld(true);
  const scene = new Scene();
  const [room, kitchen] = [L.room, L.kitchen].map((name) => {
    const group = new Group();
    group.name = name;
    scene.add(group);
    return group;
  });
  const visit = (o: Object3D) => {
    const target = ROOM_ITEM.test(o.name) ? room : KITCHEN_ITEM.test(o.name) ? kitchen : null;
    if (!target) return o.children.forEach(visit);
    const copy = copyItem(o);
    if (!copy) return;
    target.add(copy);
    items.add(o.name);
  };
  visit(source);
  return { scene, items, missingTextures: [...materials.values()].some((m) => m.missing) };
}

export async function toGlb(scene: Scene): Promise<Blob> {
  const data = await new GLTFExporter().parseAsync(scene, { binary: true, trs: true });
  return new Blob([data as ArrayBuffer], { type: "model/gltf-binary" });
}

/** e.g. `kuzhina-krasniqi_2026-12-31.glb`. */
export function glbFilename(projectName: string, date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${slug(projectName) || "furniflow"}_${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.glb`;
}
