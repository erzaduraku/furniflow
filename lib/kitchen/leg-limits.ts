// Plain numbers only: client components read them without zod or the cabinet engine.

export const STANDARD_LEG_MM = 100;
export const BASE_HEIGHT_MM = 880;
/** The box of a base cabinet, without its legs. */
export const BASE_BOX_MM = BASE_HEIGHT_MM - STANDARD_LEG_MM;
/** Shorter legs take no plinth; taller ones leave less than 400 mm between the worktop and the upper cabinets. */
export const LEG_RANGE_MM = { min: 60, max: 180 } as const;
/** Thickest band a cabinet accepts. */
export const EDGING_MAX_MM = 3;
