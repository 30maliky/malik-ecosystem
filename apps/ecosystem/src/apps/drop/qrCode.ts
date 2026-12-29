/**
 * Minimal, zero-dependency, 100% offline QR Code generator (Byte mode, ECC Level L, Versions 1–4).
 * Supports up to 78 UTF-8 bytes — ideal for LAN URLs like `http://192.168.1.42:47831/?pin=123456`.
 */

// GF(256) with primitive polynomial 0x11D
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255]!;
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a]! + GF_LOG[b]!]!;
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly: Uint8Array = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i]!;
    for (let j = 0; j < poly.length; j++) {
      next[j] = (next[j] ?? 0) ^ poly[j]!;
      next[j + 1] = (next[j + 1] ?? 0) ^ gfMul(poly[j]!, factor);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data: Uint8Array, ecLen: number): Uint8Array {
  const gen = rsGeneratorPoly(ecLen);
  const rem = new Uint8Array(ecLen);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i]! ^ rem[0]!;
    rem.copyWithin(0, 1);
    rem[ecLen - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecLen; j++) {
        rem[j] = rem[j]! ^ gfMul(gen[j + 1]!, factor);
      }
    }
  }
  return rem;
}

interface VersionSpec {
  version: number;
  size: number;
  dataCodewords: number;
  ecCodewords: number;
  alignment: number[];
}

// Single-block ECC-L specs for Versions 1–4
const VERSIONS: VersionSpec[] = [
  { version: 1, size: 21, dataCodewords: 19, ecCodewords: 7, alignment: [] },
  { version: 2, size: 25, dataCodewords: 34, ecCodewords: 10, alignment: [6, 18] },
  { version: 3, size: 29, dataCodewords: 55, ecCodewords: 15, alignment: [6, 22] },
  { version: 4, size: 33, dataCodewords: 80, ecCodewords: 20, alignment: [6, 26] }
];

function computeFormatBits(mask: number): number {
  // ECC Level L = 01 (2 bits), mask = 3 bits -> 5 data bits
  const data = (0b01 << 3) | (mask & 0b111);
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) {
      rem ^= 0b10100110111 << (i - 10);
    }
  }
  return ((data << 10) | rem) ^ 0b101010000010010;
}

export function generateQrMatrix(text: string): boolean[][] | null {
  const bytes = new TextEncoder().encode(text);
  const spec = VERSIONS.find((v) => bytes.length <= v.dataCodewords - 2);
  if (!spec) return null;

  // 1. Encode Byte mode bitstream: 0100 + 8-bit len + payload + terminator + pad
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };

  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);

  const maxBits = spec.dataCodewords * 8;
  const term = Math.min(4, maxBits - bits.length);
  for (let i = 0; i < term; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (bits.length < maxBits) {
    pushBits(padBytes[padIdx % 2]!, 8);
    padIdx++;
  }

  const dataCw = new Uint8Array(spec.dataCodewords);
  for (let i = 0; i < spec.dataCodewords; i++) {
    let val = 0;
    for (let b = 0; b < 8; b++) val = (val << 1) | (bits[i * 8 + b] ?? 0);
    dataCw[i] = val;
  }
  const ecCw = rsRemainder(dataCw, spec.ecCodewords);
  const allCw = new Uint8Array(dataCw.length + ecCw.length);
  allCw.set(dataCw, 0);
  allCw.set(ecCw, dataCw.length);

  // 2. Build module grid & function mask
  const n = spec.size;
  const grid: boolean[][] = Array.from({ length: n }, () => Array<boolean>(n).fill(false));
  const isFn: boolean[][] = Array.from({ length: n }, () => Array<boolean>(n).fill(false));

  const setMod = (r: number, c: number, dark: boolean) => {
    if (r < 0 || c < 0 || r >= n || c >= n) return;
    grid[r]![c] = dark;
    isFn[r]![c] = true;
  };

  const drawFinder = (r0: number, c0: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || c < 0 || r >= n || c >= n) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark =
          inOuter &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setMod(r, c, dark);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    setMod(6, i, i % 2 === 0);
    setMod(i, 6, i % 2 === 0);
  }

  // Alignment pattern (Versions 2–4 have 1 center at [last, last])
  if (spec.alignment.length >= 2) {
    const center = spec.alignment[spec.alignment.length - 1]!;
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
        setMod(center + dr, center + dc, dark);
      }
    }
  }

  // Dark module & reserve format info strips
  setMod(n - 8, 8, true);
  for (let i = 0; i <= 8; i++) {
    if (!isFn[8]![i]) isFn[8]![i] = true;
    if (!isFn[i]![8]) isFn[i]![8] = true;
  }
  for (let i = n - 8; i < n; i++) {
    isFn[8]![i] = true;
    isFn[i]![8] = true;
  }

  // 3. Place data + EC bits in zigzag order with mask 0 ((r + c) % 2 === 0)
  const mask = 0;
  let bitIdx = 0;
  const totalBits = allCw.length * 8;
  let upward = true;

  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < n; vert++) {
      const r = upward ? n - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (isFn[r]![c]) continue;
        let dark = false;
        if (bitIdx < totalBits) {
          const byte = allCw[bitIdx >> 3]!;
          dark = ((byte >> (7 - (bitIdx & 7))) & 1) === 1;
          bitIdx++;
        }
        if ((r + c) % 2 === 0) dark = !dark;
        grid[r]![c] = dark;
      }
    }
    upward = !upward;
  }

  // 4. Write 15-bit format info (MSB-first, ISO/IEC 18004 Fig. 25)
  // Bit index i=0 is MSB (bit 14), i=14 is LSB (bit 0).
  const fmt = computeFormatBits(mask);
  const fmtBit = (i: number) => ((fmt >> (14 - i)) & 1) === 1;

  // Primary copy around top-left finder
  for (let i = 0; i <= 5; i++) setMod(8, i, fmtBit(i));
  setMod(8, 7, fmtBit(6));
  setMod(8, 8, fmtBit(7));
  setMod(7, 8, fmtBit(8));
  for (let i = 9; i < 15; i++) setMod(14 - i, 8, fmtBit(i));

  // Secondary copy: 7 vertical bits (preserving dark module at (n-8, 8)) + 8 horizontal bits
  for (let i = 0; i < 7; i++) setMod(n - 1 - i, 8, fmtBit(i));
  for (let i = 7; i < 15; i++) setMod(8, n - 15 + i, fmtBit(i));

  return grid;
}
