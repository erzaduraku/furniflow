// Plain numbers only: client components read them without zod or the cabinet engine.

export const STANDARD_LEG_MM = 100;
/** Shorter legs take no plinth; taller ones leave less than 400 mm between the worktop and the upper cabinets. */
export const LEG_RANGE_MM = { min: 60, max: 180 } as const;
/** Thickest band a cabinet accepts. */
export const EDGING_MAX_MM = 3;
