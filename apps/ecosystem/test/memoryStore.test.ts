import { describe, expect, it } from "vitest";
import { classifyClip } from "../src/apps/memory/store";

describe("Hafıza (Memory) clipboard classifier", () => {
  it("classifies URLs, code snippets, and plain text accurately", () => {
    expect(classifyClip("https://github.com/30maliky/malik-ecosystem")).toBe("link");
    expect(classifyClip("  http://localhost:5179/farsca  ")).toBe("link");
    expect(classifyClip("const x = () => {\n  return 42;\n};")).toBe("code");
    expect(classifyClip("Yarın saat 14:00'te toplantı var")).toBe("text");
    expect(classifyClip("Tek satır not (parantezli)")).toBe("text");
  });
});
