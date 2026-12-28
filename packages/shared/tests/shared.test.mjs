import assert from "node:assert/strict";
import test from "node:test";
import { tokens } from "../src/tokens.ts";
import { SUPPORTED_LOCALES, translate } from "../src/i18n.ts";

test("shared design tokens expose navy, electric blue, and soft-blue surfaces", () => {
  assert.equal(tokens.colors.navy[900], "#0B192C");
  assert.equal(tokens.colors.electric[600], "#2563EB");
  assert.equal(tokens.colors.surface.soft, "#F4F8FF");
});

test("en, rw, and fr translations resolve without missing strings", () => {
  for (const locale of SUPPORTED_LOCALES) {
    assert.ok(translate(locale, "nav.discover").length > 0);
    assert.ok(translate(locale, "nav.claimsAppeals").length > 0);
    assert.ok(translate(locale, "rule.noSms").length > 0);
    assert.ok(translate(locale, "rule.matchAdvisory").length > 0);
  }
});
