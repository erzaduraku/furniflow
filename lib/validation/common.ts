import { z } from "zod";

import "@/lib/i18n/zod-sq";

// Mirrors the database CHECK constraints. Lengths are integer millimeters.

export const uuidSchema = z.uuid();

/** Optional text: trims, turns empty strings into null, and enforces a maximum length. */
export function optionalText(max: number) {
  return z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional();
}

export function requiredText(max: number) {
  return z.string().trim().min(1, "Kjo fushë është e detyrueshme.").max(max);
}

/** Integer millimeters within [min, max]. */
export function mm(min: number, max: number = 1_000_000) {
  return z.number().int("Shkruaj milimetra të plotë, pa presje.").min(min).max(max);
}

/** Signed integer millimeter coordinate. */
export const coordinateMm = z.number().int().min(-1_000_000).max(1_000_000);

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email());

export const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .transform((value) => (value === "" ? null : value))
  .pipe(z.email().nullable())
  .nullable()
  .optional();

/** Collapses whitespace and turns a leading international "00" into "+". */
export function normalizePhone(value: string): string {
  return value.trim().replace(/\s+/g, " ").replace(/^00(?=\d)/, "+");
}

export const optionalPhone = optionalText(50)
  .transform((value) => (value == null ? value : normalizePhone(value)))
  .refine(
    (value) => value == null || /^\+?[0-9(][0-9 ()./-]*$/.test(value),
    "Përdor vetëm shifra, hapësira dhe + ( ) - . /",
  )
  .refine(
    (value) => value == null || value.replace(/\D/g, "").length >= 3,
    "Numri i telefonit është shumë i shkurtër.",
  );

/** Flexible JSON object for configuration (`properties`, `snapshot`). */
export const jsonObjectSchema = z.record(z.string(), z.json());
