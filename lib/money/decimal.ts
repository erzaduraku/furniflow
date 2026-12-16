/*
 * Exact decimal arithmetic for money and quantities: values are bigint micro-units (10^-6), so sums and products never
 * pick up binary floating-point error. Rounding is half away from zero, the same rule as Postgres `round(numeric, n)`,
 * which recomputes and checks the stored totals.
 */

export type Decimal = bigint;

const SCALE_DIGITS = 6;
// BigInt() instead of bigint literals: the TypeScript target is ES2017.
const B0 = BigInt(0);
const B1 = BigInt(1);
const B2 = BigInt(2);
const B10 = BigInt(10);
const SCALE = B10 ** BigInt(SCALE_DIGITS);
const DECIMAL_PATTERN = /^(-)?(\d+)(?:\.(\d+))?$/;

export const ZERO: Decimal = B0;

/** Parses "12.5", "-3", 12.5. Numbers are read via their 6-decimal representation. Throws on anything else. */
export function dec(value: string | number | bigint): Decimal {
  if (typeof value === "bigint") return value * SCALE;
  const text = typeof value === "number" ? numberText(value) : value.trim();
  const match = DECIMAL_PATTERN.exec(text);
  if (!match) throw new RangeError(`Not a decimal number: ${String(value)}`);
  const [, sign, whole, fraction = ""] = match;
  // Extra fraction digits are rounded half away from zero into the 6-digit scale.
  let units = BigInt(whole) * SCALE + BigInt(fraction.slice(0, SCALE_DIGITS).padEnd(SCALE_DIGITS, "0"));
  if (fraction.length > SCALE_DIGITS && Number(fraction[SCALE_DIGITS]) >= 5) units += B1;
  return sign ? -units : units;
}

function numberText(value: number): string {
  if (!Number.isFinite(value)) throw new RangeError(`Not a finite number: ${value}`);
  return value.toFixed(SCALE_DIGITS + 1);
}

/** Null-safe parse: null/undefined/"" stay null. */
export function decOrNull(value: string | number | null | undefined): Decimal | null {
  return value === null || value === undefined || value === "" ? null : dec(value);
}

export function isDecimalText(value: string): boolean {
  return DECIMAL_PATTERN.test(value.trim());
}

export const add = (...values: Decimal[]): Decimal => values.reduce((sum, v) => sum + v, ZERO);
export const sub = (a: Decimal, b: Decimal): Decimal => a - b;

/** a × b, rounded half away from zero to the internal scale. */
export function mul(a: Decimal, b: Decimal): Decimal {
  return divRound(a * b, SCALE);
}

/** a ÷ b, rounded half away from zero to the internal scale. */
export function div(a: Decimal, b: Decimal): Decimal {
  if (b === ZERO) throw new RangeError("Division by zero");
  return divRound(a * SCALE, b);
}

function divRound(numerator: bigint, denominator: bigint): bigint {
  const negative = numerator < B0 !== denominator < B0;
  const n = numerator < B0 ? -numerator : numerator;
  const d = denominator < B0 ? -denominator : denominator;
  const q = (n * B2 + d) / (d * B2);
  return negative ? -q : q;
}

/** Rounds to `places` decimals (0–6), half away from zero. */
export function round(value: Decimal, places: number): Decimal {
  const step = B10 ** BigInt(SCALE_DIGITS - places);
  return divRound(value, step) * step;
}

export const round2 = (value: Decimal): Decimal => round(value, 2);

/** Percentage of a value: value × pct / 100 (not rounded). */
export const percentOf = (value: Decimal, pct: Decimal): Decimal => div(mul(value, pct), dec(100));

export const compare = (a: Decimal, b: Decimal): -1 | 0 | 1 => (a < b ? -1 : a > b ? 1 : 0);
export const isZero = (value: Decimal): boolean => value === ZERO;

/** Fixed-point text with exactly `places` decimals (value rounded first). */
export function toFixed(value: Decimal, places: number): string {
  const rounded = round(value, places);
  const negative = rounded < B0;
  const abs = negative ? -rounded : rounded;
  const whole = abs / SCALE;
  const fraction = (abs % SCALE).toString().padStart(SCALE_DIGITS, "0").slice(0, places);
  return `${negative ? "-" : ""}${whole}${places > 0 ? `.${fraction}` : ""}`;
}

/** Shortest text without trailing zeros (for quantities). */
export function toPlain(value: Decimal): string {
  const text = toFixed(value, SCALE_DIGITS);
  return text.includes(".") ? text.replace(/\.?0+$/, "") : text;
}

const CURRENCY_SYMBOLS: Record<string, string> = { EUR: "€", USD: "$", GBP: "£", CHF: "CHF " };

/** "€1,234.50" from an exact decimal (no floating-point formatting). Unknown currencies use the code as prefix. */
export function formatMoney(value: Decimal | string | null | undefined, currency: string): string {
  if (value === null || value === undefined || value === "") return "—";
  const amount = typeof value === "string" ? dec(value) : value;
  const [whole, fraction] = toFixed(amount < B0 ? -amount : amount, 2).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${amount < B0 ? "-" : ""}${CURRENCY_SYMBOLS[currency] ?? `${currency} `}${grouped}.${fraction}`;
}

export function formatQuantity(value: Decimal | string): string {
  const amount = typeof value === "string" ? dec(value) : value;
  const [whole, fraction] = toPlain(amount).split(".");
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}${fraction ? `.${fraction}` : ""}`;
}
