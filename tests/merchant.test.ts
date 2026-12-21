import { describe, expect, it } from "vitest";
import { cleanMerchant } from "../lib/merchant.ts";

describe("cleanMerchant", () => {
  it("keeps Uber Eats and Uber rides apart", () => {
    for (const d of ["UBER   *EATS PENDING", "UBEREATS", "UBER *EATS HELP.UBER.COM CA"]) expect(cleanMerchant(d)).toBe("Uber Eats");
    expect(cleanMerchant("UBER *TRIP HELP.UBER.COM")).toBe("Uber");
  });
  it("drops the redacted-number marker, so one shop is one merchant", () => {
    const names = ["APP.EXAMPLEWASH.COM", "APP.EXAMPLEWASH.COM ••", "APP.EXAMPLEWASH.COM ••4321"].map(cleanMerchant);
    expect(new Set(names)).toEqual(new Set(["App.examplewash.com"]));
  });
  it("folds Amazon Marketplace into Amazon but not Prime", () => {
    expect(cleanMerchant("AMZN Mktp US*AB12CD")).toBe("Amazon");
    expect(cleanMerchant("Amazon.com*XY98Z")).toBe("Amazon");
    expect(cleanMerchant("AMAZON PRIME*QQ11")).toBe("Amazon Prime");
  });
});

it("never returns an empty name", () => {
  expect(cleanMerchant("••9012")).toBe("••9012");
});
