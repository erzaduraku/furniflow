/*
 * Minimal PDF 1.4 writer for text documents: A4 pages, the standard Helvetica / Helvetica-Bold fonts (WinAnsi
 * encoding, no embedding), text, lines and filled rectangles. Content streams are uncompressed. No dependencies.
 * Coordinates are in points with the origin at the TOP-left (converted to PDF's bottom-left on output).
 */

export type FontName = "regular" | "bold";
export type TextOptions = { size?: number; font?: FontName; align?: "left" | "right" | "center"; gray?: number };

export const A4 = { width: 595.28, height: 841.89 } as const;

// Glyph widths (1/1000 em) for ASCII 32–126 from the Helvetica / Helvetica-Bold AFM metrics.
const HELVETICA = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584,
  584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667,
  611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500,
  722, 500, 500, 500, 334, 260, 334, 584,
];
const HELVETICA_BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584,
  584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667,
  611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556,
  778, 556, 556, 500, 389, 280, 389, 584,
];

// Unicode → WinAnsi for the 0x80–0x9F range; Latin-1 (0xA0–0xFF) maps to itself.
const WIN_ANSI: Record<string, number> = {
  "€": 0x80, "‚": 0x82, "„": 0x84, "…": 0x85, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97, "™": 0x99,
};

/** Text as WinAnsi byte values; characters outside the encoding become "?". */
export function encodeWinAnsi(text: string): number[] {
  const bytes: number[] = [];
  for (const char of text.normalize("NFC")) {
    const code = char.codePointAt(0) ?? 63;
    if (code === 0x09) bytes.push(0x20);
    else if (code >= 0x20 && code <= 0x7e) bytes.push(code);
    else if (code >= 0xa0 && code <= 0xff) bytes.push(code);
    else bytes.push(WIN_ANSI[char] ?? 0x3f);
  }
  return bytes;
}

export function textWidth(text: string, size: number, font: FontName = "regular"): number {
  const table = font === "bold" ? HELVETICA_BOLD : HELVETICA;
  let units = 0;
  for (const byte of encodeWinAnsi(text)) units += byte >= 32 && byte <= 126 ? table[byte - 32] : 556;
  return (units * size) / 1000;
}

/** Greedy word wrap; words longer than the width are broken. Explicit newlines are kept. */
export function wrapText(text: string, maxWidth: number, size: number, font: FontName = "regular"): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (textWidth(candidate, size, font) <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      let rest = word;
      while (textWidth(rest, size, font) > maxWidth && rest.length > 1) {
        let cut = rest.length - 1;
        while (cut > 1 && textWidth(rest.slice(0, cut), size, font) > maxWidth) cut--;
        lines.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }
      line = rest;
    }
    lines.push(line);
  }
  return lines;
}

const fmt = (n: number) => (Math.round(n * 100) / 100).toString();

function pdfString(text: string): string {
  let out = "(";
  for (const byte of encodeWinAnsi(text)) {
    if (byte === 0x28 || byte === 0x29 || byte === 0x5c) out += `\\${String.fromCharCode(byte)}`;
    else out += String.fromCharCode(byte);
  }
  return `${out})`;
}

export class PdfDocument {
  private pages: string[][] = [];
  readonly width = A4.width;
  readonly height = A4.height;

  constructor(private readonly info: { title?: string; author?: string } = {}) {}

  get pageCount() {
    return this.pages.length;
  }

  addPage(): number {
    this.pages.push([]);
    return this.pages.length - 1;
  }

  private ops(page?: number) {
    if (this.pages.length === 0) this.addPage();
    return this.pages[page ?? this.pages.length - 1];
  }

  text(x: number, y: number, value: string, options: TextOptions & { page?: number } = {}) {
    const size = options.size ?? 10;
    const font = options.font ?? "regular";
    const w = textWidth(value, size, font);
    const left = options.align === "right" ? x - w : options.align === "center" ? x - w / 2 : x;
    this.ops(options.page).push(
      `BT /${font === "bold" ? "F2" : "F1"} ${fmt(size)} Tf ${fmt(options.gray ?? 0)} g ${fmt(left)} ${fmt(this.height - y)} Td ${pdfString(value)} Tj ET`,
    );
  }

  line(x1: number, y1: number, x2: number, y2: number, options: { width?: number; gray?: number; page?: number } = {}) {
    this.ops(options.page).push(`${fmt(options.width ?? 0.5)} w ${fmt(options.gray ?? 0)} G ${fmt(x1)} ${fmt(this.height - y1)} m ${fmt(x2)} ${fmt(this.height - y2)} l S`);
  }

  rect(x: number, y: number, w: number, h: number, options: { gray?: number; page?: number } = {}) {
    this.ops(options.page).push(`${fmt(options.gray ?? 0.9)} g ${fmt(x)} ${fmt(this.height - y - h)} ${fmt(w)} ${fmt(h)} re f`);
  }

  /** Serializes the document (PDF 1.4, classic cross-reference table). */
  toBytes(): Uint8Array {
    if (this.pages.length === 0) this.addPage();
    const objects: string[] = [];
    const add = (body: string) => objects.push(body); // push returns the new length = 1-based object number

    const catalog = add(""); // placeholder, filled below
    const pagesObj = add("");
    const fontRegular = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    const fontBold = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
    const pageIds: number[] = [];
    for (const ops of this.pages) {
      const stream = ops.join("\n");
      const content = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
      pageIds.push(
        add(
          `<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 ${fmt(this.width)} ${fmt(this.height)}] /Resources << /Font << /F1 ${fontRegular} 0 R /F2 ${fontBold} 0 R >> >> /Contents ${content} 0 R >>`,
        ),
      );
    }
    objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`;
    objects[pagesObj - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;
    const infoObj = add(
      `<< /Producer (FurniFlow)${this.info.title ? ` /Title ${pdfString(this.info.title)}` : ""}${this.info.author ? ` /Author ${pdfString(this.info.author)}` : ""} >>`,
    );

    // Every character is a single byte (WinAnsi), so string length = byte length.
    let out = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
    const offsets: number[] = [];
    objects.forEach((body, index) => {
      offsets.push(out.length);
      out += `${index + 1} 0 obj\n${body}\nendobj\n`;
    });
    const xref = out.length;
    out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (const offset of offsets) out += `${String(offset).padStart(10, "0")} 00000 n \n`;
    out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R /Info ${infoObj} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

    const bytes = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
    return bytes;
  }
}
