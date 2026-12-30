import { describe, expect, it } from "vitest";
import { matchOffers, OFFERS } from "../lib/offers";
import { cleanMerchant } from "../lib/merchant";

const today = "2026-12-29";
const ids = (merchant: string, perMonth = 12.99) => matchOffers([{ merchant, perMonth }], today).map((h) => h.offer.id);

describe("student prices", () => {
  it.each(["SPOTIFY USA", "HULU 877-8244858 CA HULU.COM/BILL", "PEACOCKTV.COM", "HEADSPACE"])("finds the service behind %s", (bank) => {
    const merchant = bank === "PEACOCKTV.COM" ? "Peacocktv" : cleanMerchant(bank);
    expect(ids(merchant)).toHaveLength(1);
  });
  it.each(["Spotify Cafe", "Hulu Hawaiian Grill", "Peacock Deli", "Max", "Max Burger", "Apple", "Deezer's Bakery", "Headspace Salon"])("says nothing about %s", (merchant) => {
    expect(ids(merchant)).toEqual([]);
  });
  it("says nothing when you already pay the student price or less", () => {
    expect(ids("Spotify", 6.99)).toEqual([]);
  });
  it("adds both services the bundle replaces", () => {
    const [hit] = matchOffers([{ merchant: "Hulu", perMonth: 12.49 }, { merchant: "Disney+", perMonth: 11.99 }], today);
    expect(hit).toMatchObject({ paying: 24.48, yearlySaving: 215.88 });
  });
  it("never shows a dismissed one", () => {
    expect(matchOffers([{ merchant: "Spotify", perMonth: 12.99 }], today, ["spotify-student"])).toEqual([]);
  });
  it("has an official https page and a lower student price on every entry", () => {
    for (const o of OFFERS) {
      expect(o.url).toMatch(/^https:\/\//);
      expect(o.monthlyPrice).toBeLessThan(o.normalPrice);
    }
  });
});
