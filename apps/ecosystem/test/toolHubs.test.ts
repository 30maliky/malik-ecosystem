import { describe, expect, it } from "vitest";
import { generateQrMatrix } from "../src/apps/drop/qrCode";
import { detectMediaFromUrl } from "../src/apps/downloader/detectMedia";

describe("drop QR matrix (ISO/IEC 18004 compliance)", () => {
  it("writes MSB-first format bits and preserves the mandatory dark module at (n-8, 8)", () => {
    const matrix = generateQrMatrix("http://192.168.1.5:47831/?pin=123456");
    expect(matrix).not.toBeNull();
    const grid = matrix!;
    const n = grid.length;

    // Mandatory dark module must always be true (never overwritten by format strip)
    expect(grid[n - 8]![8]).toBe(true);

    // ECC-L (01) + Mask 0 (000) -> standard 15-bit format string: 111011111000100
    const expectedBits = "111011111000100".split("").map((b) => b === "1");

    // Primary strip around top-left finder
    const primary = [
      grid[8]![0], grid[8]![1], grid[8]![2], grid[8]![3], grid[8]![4], grid[8]![5],
      grid[8]![7], grid[8]![8], grid[7]![8],
      grid[5]![8], grid[4]![8], grid[3]![8], grid[2]![8], grid[1]![8], grid[0]![8]
    ];
    expect(primary).toEqual(expectedBits);

    // Secondary strip: 7 vertical bits bottom-left + 8 horizontal bits top-right
    const secondary = [
      grid[n - 1]![8], grid[n - 2]![8], grid[n - 3]![8], grid[n - 4]![8],
      grid[n - 5]![8], grid[n - 6]![8], grid[n - 7]![8],
      grid[8]![n - 8], grid[8]![n - 7], grid[8]![n - 6], grid[8]![n - 5],
      grid[8]![n - 4], grid[8]![n - 3], grid[8]![n - 2], grid[8]![n - 1]
    ];
    expect(secondary).toEqual(expectedBits);
  });
});

describe("downloader detectMediaFromUrl hardening", () => {
  it("does not spoof YouTube platform for lookalike hostnames", () => {
    const res = detectMediaFromUrl("https://notyoutube.com/watch?v=123");
    expect(res?.platform).not.toBe("YouTube");
  });

  it("extracts proper platform label on multi-part TLDs like .com.tr", () => {
    const res = detectMediaFromUrl("https://haber.example.com.tr/video");
    expect(res?.platform).toBe("Example");
  });
});
