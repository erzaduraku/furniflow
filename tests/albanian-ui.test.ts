import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { itemName } from "@/features/manufacturing/engine-text";
import { formatDate, formatDateTime } from "@/features/projects/format";
import { formatDateSq, formatDayMonthSq, formatLongDay, formatShortDaySq } from "@/lib/format/date-sq";
import { dbDetailSq, dbMessageSq, dbTextSq } from "@/lib/i18n/db-messages";
import "@/lib/i18n/zod-sq";

const ROOT = process.cwd();

// Whole words that never belong in Albanian text. "version", "email", "material" and "status" are Albanian words too, so
// "Version" counts only with a capital, where Albanian writes "Versioni".
const ENGLISH =
  /(?<!\p{L})(the|and|or|with|without|your|you|this|not|save|saved|saving|cancel|cancelled|delete|remove|edit|add|create|share|shared|approve|approved|rejected|accepted|pending|expired|client|clients|customer|project|projects|room|wall|door|window|drawer|cabinet|quotation|price|search|loading|error|failed|please|required|optional|open|close|back|next|previous|send|sent|publish|update|upload|download|print|settings|unknown)(?!\p{L})/iu;
const isKey = (text: string) => /^[a-z]+(_[a-z]+)+$/.test(text);
const isEnglish = (text: string) => !isKey(text) && (ENGLISH.test(text) || /(?<!\p{L})Versions?(?!\p{L}| i )/u.test(text));

// Matched against text the manufacturing engine writes; never shown.
const ALLOWED = new Set(["(not selected)"]);

function labelFiles(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && /(^|-)labels\.ts$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name));
}

/** Text values of a file: string and template literals, without imports, types, object keys and compared values. */
function visibleTexts(source: string): string[] {
  const file = ts.createSourceFile("labels.ts", source, ts.ScriptTarget.Latest, true);
  const texts: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node) || ts.isTypeNode(node)) return;
    if (ts.isPropertyAssignment(node)) return visit(node.initializer);
    if (ts.isBinaryExpression(node) && /^[!=]==?$/.test(node.operatorToken.getText())) return;
    if (ts.isElementAccessExpression(node)) return;
    if (ts.isStringLiteralLike(node)) texts.push(node.text);
    if (ts.isTemplateExpression(node)) texts.push([node.head.text, ...node.templateSpans.map((span) => span.literal.text)].join(" "));
    ts.forEachChild(node, visit);
  };
  visit(file);
  return texts;
}

describe("Albanian UI text", () => {
  const files = [...labelFiles("features"), ...labelFiles("lib")];

  it("finds the label files", () => {
    expect(files.length).toBeGreaterThan(15);
  });

  it.each(files.map((file) => [file.slice(ROOT.length + 1).replaceAll("\\", "/"), file]))("%s has no English UI words", (_name, file) => {
    expect(visibleTexts(readFileSync(file, "utf8")).filter((text) => isEnglish(text) && !ALLOWED.has(text))).toEqual([]);
  });

  it("recognises English labels and accepts Albanian ones", () => {
    const source = 'export const L = { save: "Save", a: "Cancel", b: "Delete", c: "Share", d: "Approved", e: (n: number) => `Version ${n}`, f: "Client" };';
    expect(visibleTexts(source).filter(isEnglish)).toHaveLength(7);
    for (const text of ["Ruaj", "Versioni 2", "Version i ri", "Puna për orë", "Klienti", "Miratuar", "Email"]) expect(isEnglish(text)).toBe(false);
  });
});

describe("Albanian dates", () => {
  it("writes month and day names without relying on the browser's locale data", () => {
    expect(formatDate("2026-12-27")).toBe("27 dhjetor 2026");
    expect(formatDateTime("2026-11-03T09:05:00Z")).toBe("3 nëntor 2026, 09:05 UTC");
    expect(formatLongDay("2026-12-17T09:00:00Z")).toBe("e enjte, 17 dhjetor");
    expect(formatDayMonthSq("2026-12-17T09:00:00Z")).toBe("17 dhjetor");
    expect(formatShortDaySq("2026-12-17T09:00:00Z")).toBe("17 dhj");
    // Just before midnight UTC it is already the next day in the workshop.
    expect(formatDateSq("2026-12-31T23:30:00Z")).toBe("01.01.2027");
  });
});

describe("database texts", () => {
  it("translates errors and never shows an unknown message", () => {
    expect(dbMessageSq("Project not found", "x")).toBe("Projekti nuk u gjet.");
    expect(dbMessageSq("A project cannot move from draft to completed", "x")).toBe("Projekti nuk mund të kalojë në këtë status.");
    expect(dbMessageSq('new row violates row-level security policy for table "x"', "fallback")).toBe("fallback");
  });

  it("translates notification and timeline rows and keeps typed text", () => {
    expect(dbTextSq("Design version 2: changes requested")).toBe("Versioni 2 i dizajnit: kërkohen ndryshime");
    expect(dbTextSq("Design version 3 of Kuzhina: approved")).toBe("Versioni 3 i dizajnit, Kuzhina: miratuar");
    expect(dbTextSq("Matja u caktua: 22.12.2026")).toBe("Matja u caktua: 22.12.2026");
    expect(dbDetailSq("change_request_updated", "Sirtarë: under review")).toBe("Sirtarë: në shqyrtim");
    expect(dbDetailSq("design_shared", "approved")).toBe("approved");
    expect(dbDetailSq("design_approved", "The sink is completed")).toBe("The sink is completed");
    expect(dbDetailSq("quotation_comment", "constructor")).toBe("constructor");
    expect(dbDetailSq("installation_scheduled", "2026-12-22")).toBe("22 dhjetor 2026");
  });

  it("covers every error a migration raises for users", () => {
    const dir = join(ROOT, "supabase", "migrations");
    const sql = readdirSync(dir).map((name) => readFileSync(join(dir, name), "utf8")).join("\n");
    const raised = [...sql.matchAll(/raise exception '((?:[^']|'')+)'/gi)].map((match) => match[1].replaceAll("''", "'").replaceAll("%", "x"));
    // Guards for programming mistakes; the app never sends such input.
    const internal = /cannot be changed$|^not allowed$|^room belongs|must be an? (array|object)$|^Staff must belong to a firm|^Only the read state/;
    const missing = [...new Set(raised)].filter((message) => !internal.test(message) && dbMessageSq(message, "") === "");
    expect(missing).toEqual([]);
  });
});

describe("stored material names", () => {
  it("shows preview finishes in Albanian and keeps catalog names", () => {
    expect(itemName("White melamine")).toBe("Melaminë e bardhë");
    expect(itemName("Evora Marvel")).toBe("Evora Marvel");
  });
});

describe("form messages", () => {
  it("uses Albanian for zod's own messages", () => {
    const message = (schema: z.ZodType, value: unknown) => schema.safeParse(value).error?.issues[0]?.message;
    expect(message(z.string().min(1), "")).toBe("Kjo fushë është e detyrueshme.");
    expect(message(z.email(), "x")).toBe("Emaili nuk është i vlefshëm.");
    expect(message(z.number().max(5), 9)).toBe("Duhet të jetë deri në 5.");
  });
});
