import type { MaterialSlot } from "@/engines/cabinet";

/*
 * Preview finishes for the cabinet viewer until the materials module exists. IDs are what the configuration stores;
 * a real materials table will replace this catalog. Appearance only: no thickness, no prices.
 */

export type PreviewMaterial = {
  id: string;
  name: string;
  category: "melamine" | "decor" | "lacquer" | "hdf" | "chipboard" | "mdf" | "metal" | "ceramic";
  color: string;
  roughness: number;
  /** Seamless texture served from /public (worktops); null = colour only. */
  textureUrl?: string | null;
  thicknessMm?: number | null;
};

export const PREVIEW_MATERIALS: PreviewMaterial[] = [
  { id: "preview:white", category: "melamine", name: "White melamine", color: "#f4f4f2", roughness: 0.6 },
  { id: "preview:light-grey", category: "melamine", name: "Light grey melamine", color: "#c9cbcc", roughness: 0.6 },
  { id: "preview:anthracite", category: "melamine", name: "Anthracite melamine", color: "#3c4046", roughness: 0.55 },
  { id: "preview:oak", category: "decor", name: "Natural oak decor", color: "#c8a273", roughness: 0.7 },
  { id: "preview:walnut", category: "decor", name: "Walnut decor", color: "#6b4a34", roughness: 0.7 },
  { id: "preview:sage", category: "lacquer", name: "Sage lacquer", color: "#9fb49a", roughness: 0.35 },
  { id: "preview:hdf-white", category: "hdf", name: "White HDF", color: "#ecebe6", roughness: 0.8 },
  { id: "preview:hdf-brown", category: "hdf", name: "Raw HDF", color: "#9c7b57", roughness: 0.9 },
  // The client workshop's boards (from its SketchUp components): iverica = chipboard, mediapan = MDF,
  // lesonit = hardboard, gola = aluminium grip profile.
  { id: "punetoria:iverica-bardhe", category: "chipboard", name: "Iverica e bardhë 18 mm", color: "#f2f1ec", roughness: 0.6, thicknessMm: 18 },
  { id: "punetoria:iverica-gri", category: "chipboard", name: "Iverica gri 18 mm", color: "#90968e", roughness: 0.6, thicknessMm: 18 },
  { id: "punetoria:mediapan", category: "mdf", name: "Mediapan (MDF) 18 mm", color: "#cccbc1", roughness: 0.75, thicknessMm: 18 },
  { id: "punetoria:lesonit", category: "hdf", name: "Lesonit 3 mm", color: "#a78563", roughness: 0.85, thicknessMm: 3 },
  { id: "punetoria:gola", category: "metal", name: "Profil gola (alumin i zi)", color: "#1e1e1e", roughness: 0.4 },
  // Worktop ceramics from the workshop's texture file ("textura te tavolines punes", i.e. worktop textures: Evora Ceramics, 60 × 60 cm seamless).
  { id: "punetoria:evora-belgian-fossil", category: "ceramic", name: "Evora Belgian Fossil", color: "#29282a", roughness: 0.4, textureUrl: "/materials/evora/belgian-fossil.jpg", thicknessMm: 12 },
  { id: "punetoria:evora-belgique", category: "ceramic", name: "Evora Belgique", color: "#332c26", roughness: 0.4, textureUrl: "/materials/evora/belgique.jpg", thicknessMm: 12 },
  { id: "punetoria:evora-beton", category: "ceramic", name: "Evora Beton", color: "#b4b1aa", roughness: 0.4, textureUrl: "/materials/evora/beton.jpg", thicknessMm: 12 },
  { id: "punetoria:evora-black", category: "ceramic", name: "Evora Black", color: "#222629", roughness: 0.4, textureUrl: "/materials/evora/black.jpg", thicknessMm: 12 },
  { id: "punetoria:evora-desert-anthracite", category: "ceramic", name: "Evora Desert Anthracite", color: "#54504d", roughness: 0.4, textureUrl: "/materials/evora/desert-anthracite.jpg", thicknessMm: 12 },
  { id: "punetoria:evora-desert-brown", category: "ceramic", name: "Evora Desert Brown", color: "#6a6359", roughness: 0.4, textureUrl: "/materials/evora/desert-brown.jpg", thicknessMm: 12 },
  { id: "punetoria:evora-desert-grey", category: "ceramic", name: "Evora Desert Grey", color: "#949590", roughness: 0.4, textureUrl: "/materials/evora/desert-grey.jpg", thicknessMm: 12 },
  { id: "punetoria:evora-elegance", category: "ceramic", name: "Evora Elegance", color: "#e5e4de", roughness: 0.4, textureUrl: "/materials/evora/elegance.jpg", thicknessMm: 12 },
  { id: "punetoria:evora-flash-black", category: "ceramic", name: "Evora Flash Black", color: "#3c3d38", roughness: 0.4, textureUrl: "/materials/evora/flash-black.jpg", thicknessMm: 12 },
  { id: "punetoria:evora-glossy-black", category: "ceramic", name: "Evora Glossy Black", color: "#222629", roughness: 0.4, textureUrl: "/materials/evora/glossy-black.jpg", thicknessMm: 12 },
  { id: "punetoria:evora-iron-copper", category: "ceramic", name: "Evora Iron Copper", color: "#4e392e", roughness: 0.4, textureUrl: "/materials/evora/iron-copper.jpg", thicknessMm: 12 },
  { id: "punetoria:evora-iron-grey", category: "ceramic", name: "Evora Iron Grey", color: "#4a4b47", roughness: 0.4, textureUrl: "/materials/evora/iron-grey.jpg", thicknessMm: 12 },
  { id: "punetoria:evora-krypton", category: "ceramic", name: "Evora Krypton", color: "#b3b1a9", roughness: 0.4, textureUrl: "/materials/evora/krypton.jpg", thicknessMm: 12 },
  { id: "punetoria:evora-lime-black", category: "ceramic", name: "Evora Lime Black", color: "#545552", roughness: 0.4, textureUrl: "/materials/evora/lime-black.jpg", thicknessMm: 12 },
  { id: "punetoria:evora-markina-black", category: "ceramic", name: "Evora Markina Black", color: "#232323", roughness: 0.4, textureUrl: "/materials/evora/markina-black.jpg", thicknessMm: 12 },
  { id: "punetoria:evora-marvel", category: "ceramic", name: "Evora Marvel", color: "#eaeae4", roughness: 0.4, textureUrl: "/materials/evora/marvel.jpg", thicknessMm: 12 },
  { id: "punetoria:evora-miracle", category: "ceramic", name: "Evora Miracle", color: "#e2dfd6", roughness: 0.4, textureUrl: "/materials/evora/miracle.jpg", thicknessMm: 12 },
  { id: "punetoria:evora-neige", category: "ceramic", name: "Evora Neige", color: "#f5f2eb", roughness: 0.4, textureUrl: "/materials/evora/neige.jpg", thicknessMm: 12 },
  { id: "punetoria:evora-ombre", category: "ceramic", name: "Evora Ombre", color: "#969792", roughness: 0.4, textureUrl: "/materials/evora/ombre.jpg", thicknessMm: 12 },
  { id: "punetoria:evora-palazzo", category: "ceramic", name: "Evora Palazzo", color: "#f6f6f6", roughness: 0.4, textureUrl: "/materials/evora/palazzo.jpg", thicknessMm: 12 },
  { id: "punetoria:evora-phedra", category: "ceramic", name: "Evora Phedra", color: "#aba59b", roughness: 0.4, textureUrl: "/materials/evora/phedra.jpg", thicknessMm: 12 },
  { id: "punetoria:evora-prodigy", category: "ceramic", name: "Evora Prodigy", color: "#9c9990", roughness: 0.4, textureUrl: "/materials/evora/prodigy.jpg", thicknessMm: 12 },
  { id: "punetoria:evora-rio-brown", category: "ceramic", name: "Evora Rio Brown", color: "#71624f", roughness: 0.4, textureUrl: "/materials/evora/rio-brown.jpg", thicknessMm: 12 },
  { id: "punetoria:evora-river-beton", category: "ceramic", name: "Evora River Beton", color: "#b4b1a9", roughness: 0.4, textureUrl: "/materials/evora/river-beton.jpg", thicknessMm: 12 },
  { id: "punetoria:evora-rocher-argent", category: "ceramic", name: "Evora Rocher Argent", color: "#6a6a68", roughness: 0.4, textureUrl: "/materials/evora/rocher-argent.jpg", thicknessMm: 12 },
  { id: "punetoria:evora-rocher-noir", category: "ceramic", name: "Evora Rocher Noir", color: "#343835", roughness: 0.4, textureUrl: "/materials/evora/rocher-noir.jpg", thicknessMm: 12 },
  { id: "punetoria:evora-sol", category: "ceramic", name: "Evora Sol", color: "#7a736a", roughness: 0.4, textureUrl: "/materials/evora/sol.jpg", thicknessMm: 12 },
  { id: "punetoria:evora-stucco-dark", category: "ceramic", name: "Evora Stucco Dark", color: "#72726a", roughness: 0.4, textureUrl: "/materials/evora/stucco-dark.jpg", thicknessMm: 12 },
  { id: "punetoria:evora-stucco-light", category: "ceramic", name: "Evora Stucco Light", color: "#c0bdb6", roughness: 0.4, textureUrl: "/materials/evora/stucco-light.jpg", thicknessMm: 12 },
  { id: "punetoria:evora-virtual-black", category: "ceramic", name: "Evora Virtual Black", color: "#272622", roughness: 0.4, textureUrl: "/materials/evora/virtual-black.jpg", thicknessMm: 12 },
  { id: "punetoria:evora-wonder", category: "ceramic", name: "Evora Wonder", color: "#d1c8be", roughness: 0.4, textureUrl: "/materials/evora/wonder.jpg", thicknessMm: 12 },
];

/** Shown when a slot has no material selected. */
export const DEFAULT_PREVIEW_COLORS: Record<MaterialSlot, string> = {
  body: "#e7e2d8",
  side: "#e7e2d8",
  front: "#f7f6f2",
  door: "#f7f6f2",
  drawerFront: "#f7f6f2",
  handle: "#8a8f98",
  back: "#d9d2c3",
  shelf: "#e7e2d8",
  drawerBox: "#ddd6c8",
  drawerBottom: "#cfc6b4",
};

export const HARDWARE_PREVIEW_COLOR = "#8a8f98";

const BY_ID = new Map(PREVIEW_MATERIALS.map((m) => [m.id, m]));

export function previewMaterial(id: string | null): PreviewMaterial | null {
  return id ? (BY_ID.get(id) ?? null) : null;
}
