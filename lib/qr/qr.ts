/*
 * Minimal QR code encoder (ISO/IEC 18004): byte mode, error correction L, versions 1-5 (one block, up to 106 bytes).
 * Enough for a part id on a workshop label, without a dependency.
 */

const VERSIONS = [
  { data: 19, ec: 7, align: null },
  { data: 34, ec: 10, align: 18 },
  { data: 55, ec: 15, align: 22 },
  { data: 80, ec: 20, align: 26 },
  { data: 108, ec: 26, align: 30 },
] as const;

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = EXP[i + 255] = x;
  LOG[x] = i;
  x = (x << 1) ^ (x & 0x80 ? 0x11d : 0);
}
const mul = (a: number, b: number) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function errorCorrection(data: number[], count: number): number[] {
  let generator = [1];
  for (let i = 0; i < count; i++) {
    const next = new Array<number>(generator.length + 1).fill(0);
    generator.forEach((g, j) => {
      next[j] ^= g;
      next[j + 1] ^= mul(g, EXP[i]);
    });
    generator = next;
  }
  const rest = [...data, ...new Array<number>(count).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const factor = rest[i];
    if (factor) generator.forEach((g, j) => (rest[i + j] ^= mul(g, factor)));
  }
  return rest.slice(data.length);
}

const MASKS: ((r: number, c: number) => boolean)[] = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

/** Penalty score of the standard (runs, blocks, finder look-alikes, dark balance). */
function penalty(m: boolean[][]): number {
  const n = m.length;
  let score = 0;
  const lines = [...m, ...m.map((_, c) => m.map((row) => row[c]))];
  for (const line of lines) {
    for (let i = 0, run = 1; i < n; i++, run++) {
      if (i + 1 < n && line[i + 1] === line[i]) continue;
      if (run >= 5) score += run - 2;
      run = 0;
    }
    const text = line.map((v) => (v ? "1" : "0")).join("");
    for (let i = 0; i + 11 <= n; i++) {
      const part = text.slice(i, i + 11);
      if (part === "10111010000" || part === "00001011101") score += 40;
    }
  }
  for (let r = 0; r + 1 < n; r++) for (let c = 0; c + 1 < n; c++) if (m[r][c] === m[r][c + 1] && m[r][c] === m[r + 1][c] && m[r][c] === m[r + 1][c + 1]) score += 3;
  const dark = m.flat().filter(Boolean).length;
  return score + Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10;
}

/** Dark modules of the code (no quiet zone); null when the text does not fit. */
export function qrMatrix(text: string): boolean[][] | null {
  const bytes = [...new TextEncoder().encode(text)];
  const index = VERSIONS.findIndex((v) => bytes.length + 2 <= v.data);
  if (index < 0) return null;
  const { data: capacity, ec, align } = VERSIONS[index];

  // Mode 0100 + 8-bit length + bytes + terminator, all shifted by the 4-bit mode.
  const nibbles = [4, bytes.length >> 4, bytes.length & 15, ...bytes.flatMap((b) => [b >> 4, b & 15]), 0];
  const data: number[] = [];
  for (let i = 0; i < nibbles.length; i += 2) data.push((nibbles[i] << 4) | nibbles[i + 1]);
  for (let pad = 0xec; data.length < capacity; pad ^= 0xec ^ 0x11) data.push(pad);
  const codewords = [...data, ...errorCorrection(data, ec)];

  const n = 21 + index * 4;
  const modules: (boolean | null)[][] = Array.from({ length: n }, () => new Array<boolean | null>(n).fill(null));
  const finder = (r0: number, c0: number) => {
    for (let r = -1; r <= 7; r++)
      for (let c = -1; c <= 7; c++) {
        if (r0 + r < 0 || r0 + r >= n || c0 + c < 0 || c0 + c >= n) continue;
        const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3));
        modules[r0 + r][c0 + c] = ring !== 2 && ring !== 4;
      }
  };
  finder(0, 0);
  finder(0, n - 7);
  finder(n - 7, 0);
  if (align !== null) for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) modules[align + r][align + c] = Math.max(Math.abs(r), Math.abs(c)) !== 1;
  for (let i = 8; i < n - 8; i++) modules[6][i] = modules[i][6] = i % 2 === 0;

  const format = (target: (boolean | null)[][], mask: number) => {
    const value = (1 << 3) | mask;
    let rest = value << 10;
    for (let i = 14; i >= 10; i--) if ((rest >> i) & 1) rest ^= 0x537 << (i - 10);
    const bits = ((value << 10) | rest) ^ 0x5412;
    for (let i = 0; i < 15; i++) {
      const dark = ((bits >> i) & 1) === 1;
      target[i < 6 ? i : i < 8 ? i + 1 : n - 15 + i][8] = dark;
      target[8][i < 8 ? n - 1 - i : i === 8 ? 7 : 14 - i] = dark;
    }
    target[n - 8][8] = true;
  };
  format(modules, 0); // Reserves the format area; the real mask is written below.

  const free: [number, number][] = [];
  for (let right = n - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right--;
    for (let i = 0; i < n; i++) {
      const r = up ? n - 1 - i : i;
      for (const c of [right, right - 1]) if (modules[r][c] === null) free.push([r, c]);
    }
  }

  let best: { score: number; matrix: boolean[][] } | null = null;
  MASKS.forEach((masked, mask) => {
    const matrix = modules.map((row) => row.map((v) => v === true));
    free.forEach(([r, c], i) => {
      const bit = i < codewords.length * 8 ? (codewords[i >> 3] >> (7 - (i & 7))) & 1 : 0;
      matrix[r][c] = (bit === 1) !== masked(r, c);
    });
    format(matrix, mask);
    const score = penalty(matrix);
    if (!best || score < best.score) best = { score, matrix };
  });
  return (best as { matrix: boolean[][] } | null)?.matrix ?? null;
}

/** SVG path of the dark modules, one unit per module. */
export function qrPath(matrix: boolean[][]): string {
  return matrix.flatMap((row, r) => row.map((dark, c) => (dark ? `M${c} ${r}h1v1h-1z` : ""))).join("");
}
