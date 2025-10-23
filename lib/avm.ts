// lib/avm.ts
export interface AvmEstimate {
    value: number;
    confidence: "Low" | "Medium" | "High" | string;
    source: string;
  }
  
  /**
   * Fetch a home-value estimate using Estated's client-side sandbox.
   * You must set NEXT_PUBLIC_ESTATED_TOKEN in .env.local (sandbox/“test” is fine for week 1).
   */
  export async function fetchHomeValue(address: string): Promise<AvmEstimate> {
    const token = process.env.NEXT_PUBLIC_ESTATED_TOKEN;
    if (!token) throw new Error("Missing NEXT_PUBLIC_ESTATED_TOKEN");
  
    const url = new URL("https://api.estated.com/property/v3");
    url.searchParams.set("token", token);
    url.searchParams.set("address", address);
  
    const res = await fetch(url.toString(), { method: "GET" });
    if (!res.ok) throw new Error(`AVM request failed (${res.status})`);
  
    const json = await res.json();
  
    // Shape is simplified for MVP; adapt as needed to your actual sandbox payload
    const avm = json?.data?.valuation?.value || json?.data?.assessment?.market?.value;
    const conf = json?.data?.valuation?.confidence || "Medium";
  
    if (!avm || Number.isNaN(Number(avm))) {
      throw new Error("No estimate returned");
    }
  
    return {
      value: Math.round(Number(avm)),
      confidence: String(conf),
      source: "Estated",
    };
  }
  