// lib/rentcast.ts
export type RentcastValueEstimate = {
    price: number;              // market value estimate
    priceRangeLow?: number;
    priceRangeHigh?: number;
    formattedAddress?: string;
  };
  
  function normalizeAddress(address: string) {
    return address.trim();
  }
  
  /**
   * Calls RentCast AVM "Value Estimate" endpoint:
   *   GET https://api.rentcast.io/v1/avm/value?address=...
   * Docs: https://developers.rentcast.io/reference/property-valuation
   */
  export async function fetchRentcastValueEstimate(address: string): Promise<RentcastValueEstimate> {
    const key = process.env.NEXT_PUBLIC_RENTCAST_KEY;
    if (!key) throw new Error("Missing NEXT_PUBLIC_RENTCAST_KEY");
  
    const url = `https://api.rentcast.io/v1/avm/value?address=${encodeURIComponent(
      normalizeAddress(address)
    )}`;
  
    const res = await fetch(url, {
      headers: { "X-Api-Key": key },
      // Avoid Vercel caching while you iterate
      cache: "no-store",
    });
  
    if (!res.ok) {
      const msg = await res.text().catch(() => "");
      throw new Error(`RentCast error ${res.status}: ${msg || res.statusText}`);
    }
  
    const json = await res.json();
    // Expected response shape shown in docs; keep defensive parsing
    const price = Number(json?.price);
    if (!Number.isFinite(price)) {
      throw new Error("No price in RentCast response.");
    }
  
    return {
      price: Math.round(price),
      priceRangeLow: json?.priceRangeLow ? Math.round(Number(json.priceRangeLow)) : undefined,
      priceRangeHigh: json?.priceRangeHigh ? Math.round(Number(json.priceRangeHigh)) : undefined,
      formattedAddress: json?.subjectProperty?.formattedAddress,
    };
  }
  