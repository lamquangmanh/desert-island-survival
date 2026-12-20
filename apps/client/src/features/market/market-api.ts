import { asRecord } from "../../shared/api/http";
import i18n from "../../i18n";

export interface Listing {
  id: string;
  sellerId: string;
  item: string;
  quantity: number;
  price: number;
  status: "active" | "cancel_pending" | "expired_pending";
  expiresAt: string;
}

export interface MarketOverview {
  balance: number;
  listings: Listing[];
  own: Listing[];
  npcPrices: Record<string, number>;
}

export function marketTutorialStep(flags: Record<string, unknown>, own: Listing[]): "create" | "cancel" | "claim" | null {
  if (flags.q30_market_tutorial === true) return null;
  const listing = own.find((entry) => entry.id === flags.q30TutorialListing);
  if (!listing || listing.status === "expired_pending") return "create";
  return listing.status === "active" ? "cancel" : "claim";
}

function listing(value: unknown): Listing | undefined {
  const row = asRecord(value);
  if (!row || typeof row.id !== "string" || typeof row.sellerId !== "string" ||
      typeof row.item !== "string" || typeof row.quantity !== "number" ||
      !Number.isSafeInteger(row.quantity) || row.quantity <= 0 ||
      typeof row.price !== "number" || !Number.isSafeInteger(row.price) || row.price <= 0 ||
      (row.status !== "active" && row.status !== "cancel_pending" && row.status !== "expired_pending") ||
      typeof row.expiresAt !== "string" || Number.isNaN(Date.parse(row.expiresAt))) return undefined;
  return {
    id: row.id, sellerId: row.sellerId, item: row.item, quantity: row.quantity,
    price: row.price, status: row.status, expiresAt: row.expiresAt,
  };
}

export function parseMarket(value: unknown): MarketOverview {
  const data = asRecord(value);
  const prices = asRecord(data?.npcPrices);
  if (!data || !Array.isArray(data.listings) || !Array.isArray(data.own) ||
      typeof data.balance !== "number" || !Number.isSafeInteger(data.balance) || data.balance < 0 || !prices) {
    throw new Error(i18n.t("market.invalidResponse"));
  }
  const listings = data.listings.map(listing);
  const own = data.own.map(listing);
  if (listings.some((entry) => !entry) || own.some((entry) => !entry)) throw new Error(i18n.t("market.invalidResponse"));
  const npcPrices: Record<string, number> = {};
  for (const [item, price] of Object.entries(prices)) {
    if (typeof price !== "number" || !Number.isSafeInteger(price) || price <= 0) throw new Error(i18n.t("market.invalidResponse"));
    npcPrices[item] = price;
  }
  return {
    balance: data.balance,
    listings: listings.filter((entry): entry is Listing => entry !== undefined),
    own: own.filter((entry): entry is Listing => entry !== undefined),
    npcPrices,
  };
}

export function parseMarketResult(value: unknown): { status: string } {
  const result = asRecord(value);
  if (!result || typeof result.status !== "string") throw new Error(i18n.t("market.invalidResponse"));
  return { status: result.status };
}
