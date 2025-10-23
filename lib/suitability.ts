// lib/suitability.ts

/** -------- Spread evaluation (kept for backward compatibility) -------- */

export type SpreadStatus = "not_fit" | "caution" | "fit";

/**
 * Evaluates spread = netYield - loanApr with your thresholds:
 *   < 3%  -> not_fit
 *   3–5%  -> caution
 *   >= 5% -> fit
 */
export function evaluateSpread(netYield: number, loanApr: number) {
  const spread = netYield - loanApr;

  let status: SpreadStatus = "not_fit";
  let message = "Spread < 3% vs your APR.";

  if (spread >= 5) {
    status = "fit";
    message = "Attractive spread (≥ 5%).";
  } else if (spread >= 3) {
    status = "caution";
    message = "Marginal spread (3–5%).";
  }

  return { spread, status, message };
}

/** -------- Simple checks (kept, but made more robust) -------- */

export function checkAccredited(required: boolean, isAccredited: boolean) {
  if (required && !isAccredited) return { ok: false, msg: "Accredited investors only." };
  return { ok: true, msg: "" };
}

/**
 * Basic term check:
 * - If product term > user target term, flag as mismatch.
 * For a gentler UX, we also export a tolerant version below.
 */
export function checkTerm(productYears: number, userYears: number) {
  if (productYears > userYears) {
    return { ok: false, msg: `Investment term (${productYears}y) exceeds your selected loan term (${userYears}y).` };
  }
  return { ok: true, msg: "" };
}

/**
 * Normalize many possible risk labels to a canonical scale we can compare.
 * Accepts product risks like: "Low", "Medium", "Moderate", "High", "Very High".
 */
function normalizeProductRisk(risk: string): "Low" | "Medium" | "High" | "Very High" {
  const r = (risk || "").toLowerCase().trim();
  if (r.includes("very") && r.includes("high")) return "Very High";
  if (r === "moderate") return "Medium";
  if (r === "medium") return "Medium";
  if (r === "high") return "High";
  return "Low";
}

export type UserRiskTolerance = "Low" | "Moderate" | "High";

/**
 * Compare product risk vs user tolerance.
 * - Low(0), Medium(1), High(2), Very High(3)
 * - User: Low(0), Moderate(1), High(3)  (High tolerance lets everything through)
 */
export function checkRisk(
  productRisk: "Low" | "Medium" | "High" | "Very High" | string,
  userTolerance: UserRiskTolerance
) {
  const pr = normalizeProductRisk(productRisk);
  const scale: Record<"Low" | "Medium" | "High" | "Very High", number> = {
    Low: 0,
    Medium: 1,
    High: 2,
    "Very High": 3,
  };
  const tol: Record<UserRiskTolerance, number> = { Low: 0, Moderate: 1, High: 3 };

  const ok = scale[pr] <= tol[userTolerance];
  if (!ok) return { ok: false, msg: `Product risk (${pr}) exceeds your tolerance (${userTolerance}).` };
  return { ok: true, msg: "" };
}

/** -------- Extra helpers (optional but useful) -------- */

/** Gentle term check with ±2y tolerance. If you prefer strict, use checkTerm above. */
export function checkTermWithTolerance(productYears?: number, userYears?: number, toleranceYears = 2) {
  if (!productYears || !userYears) return { ok: true, msg: "" };
  const ok = Math.abs(productYears - userYears) <= toleranceYears;
  if (!ok) {
    return { ok: false, msg: `Term mismatch: product ${productYears}y vs your ${userYears}y (±${toleranceYears}y).` };
  }
  return { ok: true, msg: "" };
}

/** Optional: enforce minimum investment if your dataset includes it. */
export function checkMinInvestment(minInvestment?: number, loanAmount?: number) {
  if (!minInvestment || !loanAmount) return { ok: true, msg: "" };
  const ok = loanAmount >= minInvestment;
  if (!ok) return { ok: false, msg: `Minimum investment is $${minInvestment.toLocaleString()}.` };
  return { ok: true, msg: "" };
}

/** -------- Unified suitability (recommended) -------- */

export type SuitabilityStatus = SpreadStatus; // "fit" | "caution" | "not_fit"

export interface SuitabilityContext {
  loanAPR: number;              // from credit band or manual
  loanAmount?: number;          // desired draw (optional)
  termYears?: number;           // user target term (optional)
  isAccredited?: boolean;       // user accreditation
  riskTolerance?: UserRiskTolerance; // user risk tolerance
}

export interface SuitabilityResult {
  status: SuitabilityStatus;
  spread: number;
  reasons: string[]; // human-readable explanations to show under a grayed card
}

/**
 * Combine all checks into one summary suitable for the UI.
 * - Start with spread status
 * - Upgrade to not_fit if any hard blocker fails (accreditation, minInvestment)
 * - Downgrade to caution for softer mismatches (term tolerance, risk tolerance)
 */
export function evaluateSuitability(
  product: {
    netReturn: number;
    risk: string;
    accredited?: boolean;          // legacy field in your current JSON
    requiresAccredited?: boolean;  // newer field if you add it later
    termYears?: number;
    minInvestment?: number;
  },
  ctx: SuitabilityContext
): SuitabilityResult {
  const reasons: string[] = [];

  // 1) Spread
  const sp = evaluateSpread(product.netReturn, ctx.loanAPR);
  if (sp.message) reasons.push(sp.message);

  // 2) Accreditation
  const requires = product.requiresAccredited ?? product.accredited ?? false;
  const acc = checkAccredited(requires, !!ctx.isAccredited);
  if (!acc.ok && acc.msg) reasons.push(acc.msg);

  // 3) Minimum investment (optional)
  const min = checkMinInvestment(product.minInvestment, ctx.loanAmount);
  if (!min.ok && min.msg) reasons.push(min.msg);

  // 4) Term fit (gentle)
  const tm = checkTermWithTolerance(product.termYears, ctx.termYears);
  if (!tm.ok && tm.msg) reasons.push(tm.msg);

  // 5) Risk fit
  const rk = checkRisk(product.risk, ctx.riskTolerance ?? "Moderate");
  if (!rk.ok && rk.msg) reasons.push(rk.msg);

  // Decide final status
  let status: SuitabilityStatus = sp.status;

  // Hard blockers -> not_fit
  if (!acc.ok || !min.ok) {
    status = "not_fit";
  } else if (!tm.ok || !rk.ok) {
    // Softer issues -> at least caution
    status = status === "fit" ? "caution" : status;
  }

  return { status, spread: sp.spread, reasons };
}
