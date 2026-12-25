import { ISLAND_SAGE } from "./island-sage";
import { L_WALNUT_WHITE } from "./l-walnut-white";
import { ROW_WHITE } from "./row-white";
import type { KitchenTemplate } from "./types";
import { U_ANTHRACITE } from "./u-anthracite";

export const KITCHEN_TEMPLATES: readonly KitchenTemplate[] = [L_WALNUT_WHITE, ROW_WHITE, U_ANTHRACITE, ISLAND_SAGE];

export const templateById = (id: string) => KITCHEN_TEMPLATES.find((t) => t.id === id) ?? null;

export type { KitchenShape, KitchenTemplate, ModuleRole, RunSide, TemplateModule, TemplateRun } from "./types";
