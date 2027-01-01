import { ISLAND_SAGE } from "./island-sage";
import { L_WALNUT_WHITE } from "./l-walnut-white";
import { ISLANDS } from "./islands";
import { L_SHAPES } from "./l-shapes";
import { ROW_WHITE } from "./row-white";
import { ROWS } from "./rows";
import type { KitchenTemplate } from "./types";
import { U_ANTHRACITE } from "./u-anthracite";
import { U_SHAPES } from "./u-shapes";

export const KITCHEN_TEMPLATES: readonly KitchenTemplate[] = [L_WALNUT_WHITE, ROW_WHITE, U_ANTHRACITE, ISLAND_SAGE, ...ROWS, ...L_SHAPES, ...U_SHAPES, ...ISLANDS];

export const templateById = (id: string) => KITCHEN_TEMPLATES.find((t) => t.id === id) ?? null;

export type { KitchenLook, KitchenShape, KitchenTemplate, ModuleRole, RunSide, TemplateModule, TemplateRun } from "./types";
