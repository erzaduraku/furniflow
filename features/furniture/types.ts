import type { CabinetCategory, CabinetConfig, CabinetTypeId } from "@/engines/cabinet";

export type FurnitureListItem = {
  id: string;
  name: string;
  category: CabinetCategory;
  cabinetType: CabinetTypeId;
  widthMm: number;
  heightMm: number;
  depthMm: number;
  partCount: number;
  updatedAt: string;
};

export type FurnitureItem = {
  id: string;
  projectId: string;
  roomId: string | null;
  name: string;
  config: CabinetConfig;
  /** False when the stored configuration no longer passes the engine (e.g. after a rule change). */
  configValid: boolean;
  engineVersion: number;
  updatedAt: string;
};

export type FurnitureActionResult = { error: string; fieldErrors?: Partial<Record<"name" | "type", string>> } | undefined;

export type SaveFurnitureResult = { updatedAt: string } | { error: string; conflict?: boolean; issues?: { path: string; message: string }[] };

export type SaveLayoutResult =
  | { cabinets: Record<string, string>; countertops: Record<string, string>; objects?: Record<string, string> }
  | { error: string; conflict?: boolean; issues?: { itemId: string; message: string }[] };
