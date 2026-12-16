import type { GeneratedCabinet } from "@/engines/cabinet";

/** Columns written for a generated cabinet; dimensions are copied from the validated configuration. */
export function cabinetToRow(cabinet: GeneratedCabinet) {
  const { config } = cabinet;
  return {
    category: cabinet.category,
    cabinet_type: config.type,
    width_mm: config.width,
    height_mm: config.height,
    depth_mm: config.depth,
    config,
    components: cabinet.parts,
    engine_version: cabinet.engineVersion,
  };
}
