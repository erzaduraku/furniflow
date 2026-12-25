import type { CabinetConfig } from "@/engines/cabinet";
import type { LayoutDocument } from "@/features/furniture/layout/types";

import { handleChoiceOf } from "./choose";
import { DEFAULT_HANDLE, DEFAULT_HINGE, DEFAULT_LEGS, DEFAULT_RUNNER, HANDLE_FINISH_OPTIONS, type HandleStyle, type HardwareStyle } from "./options";

/** Writes a hardware choice into cabinet configurations, so 3D, BOM, price and quotation all follow it. */

const HANDLE_TYPE: Record<HandleStyle, CabinetConfig["handle"]["type"]> = { gola: "edge-profile", bar: "bar", edge: "edge-profile", knob: "knob", push: "none" };

/** Only what changes per slot; everything else stays as each cabinet has it. */
export type HardwarePatch = { [K in keyof HardwareStyle]?: Partial<NonNullable<HardwareStyle[K]>> };

export function choicesOf(config: CabinetConfig): Required<HardwareStyle> {
  return {
    handle: handleChoiceOf({ config }) ?? DEFAULT_HANDLE,
    runner: config.hardwareStyle?.runner ?? DEFAULT_RUNNER,
    hinge: config.hardwareStyle?.hinge ?? DEFAULT_HINGE,
    legs: config.hardwareStyle?.legs ?? DEFAULT_LEGS,
  };
}

export function withHardware(config: CabinetConfig, patch: HardwarePatch): CabinetConfig {
  const now = choicesOf(config);
  const hasFronts = config.sections.some((s) => s.front === "doors" || s.front === "drawers" || s.front === "flap");
  // A finish alone never adds handles to a cabinet that has none.
  const handle = patch.handle && hasFronts && (patch.handle.style || handleChoiceOf({ config })) ? { ...now.handle, ...patch.handle } : undefined;
  const hardwareStyle: HardwareStyle = {
    ...config.hardwareStyle,
    ...(handle ? { handle } : {}),
    ...(patch.runner ? { runner: { ...now.runner, ...patch.runner } } : {}),
    ...(patch.hinge ? { hinge: { ...now.hinge, ...patch.hinge } } : {}),
    ...(patch.legs ? { legs: { ...now.legs, ...patch.legs } } : {}),
  };
  // Products picked by hand stay: the choice replaces them only where a supplier list can fill the slot.
  const next: CabinetConfig = { ...config, hardwareStyle };
  if (!handle) return next;
  return {
    ...next,
    handle: { ...config.handle, type: HANDLE_TYPE[handle.style], auto: true },
    colors: { ...config.colors, handle: HANDLE_FINISH_OPTIONS[handle.finish].color },
  };
}

/** The choice applied to the whole kitchen, or only to the cabinets in `only`. */
export function applyHardware(layout: LayoutDocument, patch: HardwarePatch, only: ReadonlySet<string> | null = null): LayoutDocument {
  return {
    ...layout,
    cabinets: layout.cabinets.map((c) => (only && !only.has(c.id) ? c : { ...c, config: withHardware(c.config, patch) })),
  };
}
