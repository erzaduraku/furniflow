import { dec, toFixed } from "@/lib/money/decimal";

import { inferAttrs, plain, type PriceCategory, type PriceItem, type PriceUnit } from "./price-item";

/** Import of a supplier list (Excel or CSV rows): column mapping, validation and the diff against the active list. */

export const IMPORT_FIELDS = ["code", "name", "category", "unit", "price", "supplier"] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];
/** Column index per field; missing = not in the file. */
export type ColumnMapping = Partial<Record<ImportField, number>>;

export const FIELD_LABELS: Record<ImportField, string> = { code: "Kodi", name: "Emri", category: "Kategoria", unit: "Njësia", price: "Çmimi", supplier: "Furnitori" };
export const REQUIRED_FIELDS: readonly ImportField[] = ["code", "name", "price"];

const HEADERS: Record<ImportField, RegExp> = {
  code: /^(kodi?|code|sku|shifra|artikulli? nr)/,
  name: /^(emri|emertimi|artikulli|pershkrimi|name|naziv)/,
  category: /^(kategoria|lloji|grupi|category)/,
  unit: /^(njesia|unit|jm|mase)/,
  price: /^(cmimi|price|cijena)/,
  supplier: /^(furnitori|furnizuesi|supplier)/,
};

export function guessMapping(headers: readonly unknown[]): ColumnMapping {
  const mapping: ColumnMapping = {};
  headers.forEach((header, index) => {
    const text = plain(String(header ?? ""));
    const field = IMPORT_FIELDS.find((f) => mapping[f] === undefined && HEADERS[f].test(text));
    if (field) mapping[field] = index;
  });
  return mapping;
}

/** CSV with quoted cells; the delimiter is the most frequent of `;`, tab and `,` in the first line. */
export function parseCsv(text: string): string[][] {
  const source = text.replace(/^﻿/, "");
  const head = source.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = [";", "\t", ","].reduce((best, d) => (head.split(d).length > head.split(best).length ? d : best), ";");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (source[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && source[i + 1] === "\n") i++;
      rows.push([...row, cell]);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) rows.push([...row, cell]);
  return rows;
}

/** "1.234,50 €", "1,234.50" or 3.5 as decimal text with two places; undefined when it is not a price. */
export function parsePrice(value: unknown): string | null | undefined {
  if (typeof value === "number") return Number.isFinite(value) && value >= 0 ? toFixed(dec(value.toFixed(2)), 2) : undefined;
  let text = String(value ?? "").replace(/€|eur|\s/gi, "");
  if (text === "" || text === "-" || text === "—") return null;
  const comma = text.lastIndexOf(",");
  const dot = text.lastIndexOf(".");
  if (comma > dot) text = text.replace(/\./g, "").replace(",", ".");
  // "1.234" or "12.500" without decimals: the dots group thousands.
  else if (comma < 0 && /^[1-9]\d{0,2}(\.\d{3})+$/.test(text)) text = text.replace(/\./g, "");
  else text = text.replace(/,/g, "");
  if (!/^\d{1,9}(\.\d+)?$/.test(text)) return undefined;
  return toFixed(dec(text), 2);
}

export function categoryOf(value: string, name: string): PriceCategory {
  for (const text of [plain(value), plain(name)]) {
    if (/^mentesh|hinge/.test(text)) return "mentesha";
    if (/^kemb|^leg/.test(text)) return "kembe";
    if (/^shin|runner|^kuti metalike|tandembox/.test(text)) return "shina";
    if (/^dorez|^pull|^profil (gola|ne buze)|^mekanizem (push|shtyje)|handle/.test(text)) return "doreza";
  }
  return "tjeter";
}

export function unitOf(value: string, category: PriceCategory): PriceUnit {
  const text = plain(value);
  if (/^(pale|pair|par)/.test(text)) return "pair";
  // A box price must not be taken for the price of one piece.
  if (/^(set|kuti|pako|box|pack)/.test(text)) return "set";
  if (/^(m|ml|meter|metra?)\.?$/.test(text)) return "m";
  if (/^(cope|pcs|buc|kom)/.test(text)) return "pcs";
  return category === "shina" ? "pair" : "pcs";
}

export type ImportError = { row: number; message: string };
export type ImportResult = { items: PriceItem[]; errors: ImportError[]; supplier: string | null };

/** Rows below the header as price items. A row with an error is left out and reported with its sheet row number. */
export function mapRows(rows: readonly (readonly unknown[])[], mapping: ColumnMapping): ImportResult {
  const items: PriceItem[] = [];
  const errors: ImportError[] = [];
  const seen = new Set<string>();
  let supplier: string | null = null;

  rows.forEach((cells, index) => {
    const row = index + 2;
    const cell = (field: ImportField) => (mapping[field] === undefined ? "" : String(cells[mapping[field]] ?? "").trim());
    if (cells.every((c) => String(c ?? "").trim() === "")) return;
    const code = cell("code");
    const name = cell("name");
    const price = parsePrice(mapping.price === undefined ? "" : cells[mapping.price]);
    if (!code || !name) return errors.push({ row, message: "Mungon kodi ose emri." });
    if (code.length > 100 || name.length > 300) return errors.push({ row, message: "Kodi ose emri është shumë i gjatë." });
    if (price === undefined) return errors.push({ row, message: `Çmim i pavlefshëm: "${cell("price")}".` });
    if (seen.has(code)) return errors.push({ row, message: `Kodi ${code} përsëritet.` });
    seen.add(code);
    supplier ??= cell("supplier") || null;
    const category = categoryOf(cell("category"), name);
    items.push({ code, name, category, unit: unitOf(cell("unit"), category), price, attrs: inferAttrs(name, category) });
  });

  return { items, errors, supplier };
}

export type ListDiff = {
  added: PriceItem[];
  changed: { item: PriceItem; from: string | null }[];
  removed: PriceItem[];
  unchanged: number;
};

/** What activating `next` would change, matched by code. */
export function diffLists(current: readonly PriceItem[], next: readonly PriceItem[]): ListDiff {
  const before = new Map(current.map((i) => [i.code, i]));
  const diff: ListDiff = { added: [], changed: [], removed: [], unchanged: 0 };
  for (const item of next) {
    const old = before.get(item.code);
    before.delete(item.code);
    const same = old && (old.price === null ? item.price === null : item.price !== null && dec(old.price) === dec(item.price));
    if (!old) diff.added.push(item);
    else if (same) diff.unchanged++;
    else diff.changed.push({ item, from: old.price });
  }
  diff.removed = [...before.values()];
  return diff;
}
