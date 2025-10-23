// lib/normalize-investments.ts
type RawInvestment = {
    id: string;
    name: string;
    netReturn: number;   // %
    termYears: number;
    liquidity: string;   // "High" | "Medium" | "Low" | "Very Low"
    risk: "Very High" | "High" | "Medium" | "Low";
    accredited: boolean;
    description?: string;
  };
  
  export type Investment = {
    id: string;
    name: string;
    netReturn: number;
    termYears: number;
    liquidity: string;
    riskLevel: "Low" | "Moderate" | "Mod-High" | "High";
    requiresAccredited: boolean;
    notes?: string;
  };
  
  const riskMap: Record<RawInvestment["risk"], Investment["riskLevel"]> = {
    "Very High": "High",
    High: "High",
    Medium: "Moderate",
    Low: "Low",
  };
  
  export function normalizeInvestments(rawJson: any): Investment[] {
    const arr: RawInvestment[] = Array.isArray(rawJson) ? rawJson : rawJson?.investments ?? [];
    return arr.map((r) => ({
      id: r.id,
      name: r.name,
      netReturn: r.netReturn,
      termYears: r.termYears,
      liquidity: r.liquidity,
      riskLevel: riskMap[r.risk] ?? "Moderate",
      requiresAccredited: !!r.accredited,
      notes: r.description,
    }));
  }
  