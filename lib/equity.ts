// lib/equity.ts
export type BandKey = "excellent" | "good" | "fair" | "poor";

type CreditBandsTable = Record<
  BandKey,
  { label: string; baseAPR: number }
>;

export function calcTappableEquity(homeValue: number, mortgageBalance: number, maxCltv = 0.8) {
  const V = Math.max(0, Number(homeValue) || 0);
  const B = Math.max(0, Number(mortgageBalance) || 0);
  const cap = Math.max(0, maxCltv * V - B);
  const ltv = V > 0 ? B / V : 0;
  return { cap, ltv };
}

export function calcCltv(homeValue: number, mortgageBalance: number, drawAmount: number) {
  const V = Math.max(0, Number(homeValue) || 0);
  const B = Math.max(0, Number(mortgageBalance) || 0);
  const A = Math.max(0, Number(drawAmount) || 0);
  return V > 0 ? (B + A) / V : 0;
}

export function estimateAPRFromBand(band: BandKey, table: CreditBandsTable) {
  const apr = table[band]?.baseAPR ?? table.good.baseAPR ?? 8.25;
  return Number(apr);
}

export function validateDrawWithinCap(draw: number, cap: number) {
  if (draw < 0) return { ok: false, msg: "Draw must be ≥ 0." };
  if (draw > cap) return { ok: false, msg: "Requested draw exceeds tappable equity cap." };
  return { ok: true, msg: "" };
}



