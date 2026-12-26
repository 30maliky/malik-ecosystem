import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ECOSYSTEM_OWNER_EMAILS,
  getAuthorizedEmails,
  isAuthorizedEcosystemEmail,
  normalizeEmail
} from "../dist/index.js";

describe("@malik/shared access policy", () => {
  it("authorizes owner email case-insensitively and trims whitespace", () => {
    assert.ok(ECOSYSTEM_OWNER_EMAILS.includes("30maliky@gmail.com"));
    assert.equal(normalizeEmail("  30MALIKY@Gmail.com "), "30maliky@gmail.com");
    assert.equal(isAuthorizedEcosystemEmail("30maliky@gmail.com"), true);
    assert.equal(isAuthorizedEcosystemEmail("  30MALIKY@GMAIL.COM  "), true);
  });

  it("rejects unauthorized, empty, or malformed emails by default", () => {
    assert.equal(isAuthorizedEcosystemEmail("other@gmail.com"), false);
    assert.equal(isAuthorizedEcosystemEmail(""), false);
    assert.equal(isAuthorizedEcosystemEmail(null), false);
    assert.equal(isAuthorizedEcosystemEmail(undefined), false);
    assert.equal(isAuthorizedEcosystemEmail("not-an-email"), false);
  });

  it("supports optional comma-separated extra emails without duplicating owner", () => {
    const list = getAuthorizedEmails("backup@example.com, 30MALIKY@gmail.com , invalid");
    assert.deepEqual(list, ["30maliky@gmail.com", "backup@example.com"]);
    assert.equal(isAuthorizedEcosystemEmail("backup@example.com", "backup@example.com"), true);
    assert.equal(isAuthorizedEcosystemEmail("stranger@example.com", "backup@example.com"), false);
  });
});
