import assert from "node:assert/strict";
import test from "node:test";
import { buildOAuthResultHtml } from "../dist/main/oauthLoopback.js";

test("buildOAuthResultHtml escapes HTML-significant characters and renders status", () => {
  const errHtml = buildOAuthResultHtml(false, '<script>alert("x")</script>&');
  assert.ok(!errHtml.includes("<script>alert"));
  assert.ok(errHtml.includes("Giriş başarısız"));
  assert.ok(!errHtml.includes("window.close()"));

  const okHtml = buildOAuthResultHtml(true, "Tamam");
  assert.ok(okHtml.includes("Giriş tamamlandı"));
  assert.ok(okHtml.includes("window.close()"));
});
