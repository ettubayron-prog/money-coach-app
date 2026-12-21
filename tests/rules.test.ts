import { describe, expect, it } from "vitest";
import { cleanMerchant } from "../lib/merchant.ts";
import { learnKey, matchRule } from "../lib/rules.ts";

const rule = (text_pattern: string) => ({ text_pattern, category_id: text_pattern });
const match = (rules: string[], description: string) => matchRule(rules.map(rule), cleanMerchant(description), description)?.text_pattern;

describe("matchRule", () => {
  it("never lets an Uber rides rule catch Uber Eats", () => {
    for (const d of ["UBER   *EATS PENDING", "UBEREATS", "UBER *EATS HELP.UBER.COM CA"]) expect(match(["uber"], d)).toBeUndefined();
    expect(match(["uber"], "UBER *TRIP HELP.UBER.COM")).toBe("uber");
    expect(match(["uber", "uber eats"], "UBER *EATS HELP.UBER.COM CA")).toBe("uber eats");
  });
  it("applies one rule to a merchant with and without the redaction marker", () => {
    for (const d of ["APP.EXAMPLEWASH.COM", "APP.EXAMPLEWASH.COM ••4321"]) expect(match(["app.examplewash.com ••"], d)).toBe("app.examplewash.com ••");
  });
  it("matches whole words only, longest rule first", () => {
    expect(match(["corner", "corner deli"], "CORNER DELI GRILL")).toBe("corner deli");
    expect(match(["corn"], "CORNER DELI")).toBeUndefined();
  });
  it("reads the raw description only when there is no merchant", () => {
    const rules = [rule("deli")];
    expect(matchRule(rules, "Corner Shop", "CORNER DELI")).toBeUndefined();
    expect(matchRule(rules, "", "CORNER DELI")?.text_pattern).toBe("deli");
  });
});

describe("always-ask stores and Zelle", () => {
  it("ignores a rule for a store that sells everything", () => {
    for (const d of ["TARGET 00012345", "WAL-MART #1234", "WM SUPERCENTER #9", "AMZN Mktp US*AB1"]) {
      expect(match(["target", "walmart", "amazon"], d)).toBeUndefined();
      expect(learnKey(cleanMerchant(d), d)).toBeNull();
    }
  });
  it("keys a Zelle rule by the person, without the bank's reference", () => {
    const d = "Zelle payment to JANE EXAMPLE JPM99ab12cd";
    expect(learnKey("Zelle", d)).toBe("zelle:jane example");
    expect(learnKey("Zelle", "Zelle payment from SAM SAMPLE ••4321")).toBe("zelle:sam sample");
    expect(match(["zelle", "zelle:jane example"], d)).toBe("zelle:jane example");
    expect(match(["zelle", "zelle:jane example"], "Zelle payment to SAM SAMPLE 12")).toBeUndefined();
    expect(learnKey("Zelle", "ZELLE")).toBeNull();
  });
});
