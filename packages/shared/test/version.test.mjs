import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  compareSemver,
  formatDisplayVersion,
  incrementEcosystemVersion,
  normalizeVersionString
} from "../dist/index.js";

describe("@malik/shared version engine", () => {
  it("strips v prefix and legacy commit suffixes", () => {
    assert.equal(normalizeVersionString("v1.0.0"), "1.0.0");
    assert.equal(normalizeVersionString("0.1.0-b9b2107"), "0.1.0");
    assert.equal(normalizeVersionString(""), "1.0.0");
  });

  it("compares semver cleanly", () => {
    assert.equal(compareSemver("1.0.1", "1.0.0"), 1);
    assert.equal(compareSemver("1.1.0", "1.0.9"), 1);
    assert.equal(compareSemver("1.0.0", "1.0.0"), 0);
    assert.equal(compareSemver("1.0.0", "1.0.2"), -1);
  });

  it("increments with standard SemVer (patch, minor, major)", () => {
    assert.equal(incrementEcosystemVersion("1.0.0"), "1.0.1");
    assert.equal(incrementEcosystemVersion("1.0.9"), "1.0.10");
    assert.equal(incrementEcosystemVersion("1.1.9", "minor"), "1.2.0");
    assert.equal(incrementEcosystemVersion("1.2.4", "major"), "2.0.0");
  });

  it("formats display version without commit hashes", () => {
    assert.equal(formatDisplayVersion("1.0.0"), "v1.0.0");
    assert.equal(formatDisplayVersion("1.0.4-abcdef1"), "v1.0.4");
  });
});
