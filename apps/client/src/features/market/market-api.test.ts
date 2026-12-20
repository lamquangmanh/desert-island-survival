import { describe, expect, it } from "vitest";
import { marketTutorialStep, parseMarket, type Listing } from "./market-api";

describe("market responses", () => {
  const listing = {
    id: "listing", sellerId: "seller", item: "wood", quantity: 3, price: 7,
    status: "active", expiresAt: "2030-01-01T00:00:00.000Z",
  };

  it("accepts listings and held refunds", () => {
    const result = parseMarket({
      balance: 12, listings: [listing], own: [{ ...listing, status: "expired_pending" }],
      npcPrices: { wood: 1 },
    });
    expect(result.own[0].status).toBe("expired_pending");
    expect(result.listings[0].price).toBe(7);
  });

  it("rejects malformed financial data", () => {
    expect(() => parseMarket({
      balance: -1, listings: [listing], own: [], npcPrices: { wood: 1 },
    })).toThrow();
    expect(() => parseMarket({
      balance: 1, listings: [{ ...listing, quantity: 1.5 }], own: [], npcPrices: { wood: 1 },
    })).toThrow();
  });

  it("guides the tutorial through listing, refund, and retries", () => {
    const active: Listing = { ...listing, status: "active" };
    const flags = { q30TutorialListing: active.id };
    expect(marketTutorialStep({}, [])).toBe("create");
    expect(marketTutorialStep(flags, [active])).toBe("cancel");
    expect(marketTutorialStep(flags, [{ ...active, status: "cancel_pending" }])).toBe("claim");
    expect(marketTutorialStep(flags, [{ ...active, status: "expired_pending" }])).toBe("create");
    expect(marketTutorialStep({ ...flags, q30_market_tutorial: true }, [active])).toBeNull();
  });
});
