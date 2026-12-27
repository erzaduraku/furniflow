import { parseCsv } from "@/lib/hardware/price-list";

/** Reads a chosen file in the browser: Excel through read-excel-file, CSV as UTF-8 or Windows-1250. */
export async function readRows(file: File): Promise<unknown[][]> {
  if (/\.csv$/i.test(file.name)) {
    const bytes = await file.arrayBuffer();
    const text = new TextDecoder("utf-8").decode(bytes);
    return parseCsv(text.includes("\uFFFD") ? new TextDecoder("windows-1250").decode(bytes) : text);
  }
  const { readSheet } = await import("read-excel-file/browser");
  return (await readSheet(file)) as unknown[][];
}
