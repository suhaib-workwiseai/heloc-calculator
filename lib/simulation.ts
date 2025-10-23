// lib/simulations.ts
export type SimMode = "split"; // we support split allocation slider (0..100%) for MVP

export interface HelocParams {
  // HELOC structure
  drawMonths: number;               // interest-only
  repayMonths: number;              // after draw ends
  aprAnnualStart: number;           // e.g. 8.25 (%)
  aprAnnualChangePerYear?: number;  // e.g. +0.5 (%/yr); 0 or undefined = fixed
  amortizeDuringRepay?: boolean;    // if true, pay down principal linearly in repay period
}

export interface InvestmentParams {
  netApyAnnual: number;             // product net return (% APY)
  productTermMonths?: number;       // e.g. 36 for 3y product
  rolloverDragBps?: number;         // optional small rollover cost each time term completes
}

export interface UserScenario {
  loanAmount: number;               // initial draw that’s invested
  horizonMonths: number;            // how long the plan runs (e.g. 120 for 10y)
  reinvestSplit: number;            // 0..1 — portion of leftover that’s reinvested; remainder is paid out
  noOutOfPocket: boolean;           // enforce monthlyYield >= payment each month
}

export interface SimPoint {
  month: number;
  aprAnnual: number;
  paymentInterest: number;
  paymentPrincipal: number;
  totalPayment: number;
  monthlyYield: number;
  payoutToUser: number;   // income paid out (from leftover)
  reinvested: number;     // leftover reinvested
  portfolio: number;      // end-of-month portfolio value
  principalOutstanding: number; // remaining loan principal
}

export interface SimResult {
  viable: boolean;
  reason?: string;
  points: SimPoint[];
  totals: {
    totalYield: number;
    totalPayments: number;          // interest + any principal amortization
    totalPayoutToUser: number;      // income taken as cash
    totalReinvested: number;        // added to portfolio from leftover
  };
  // Snapshot at horizon:
  portfolioAtTerm: number;          // portfolio before paying off remaining principal
  finalPortfolioAfterPayoff: number;// max(0, portfolio - remaining principal)
}

/** Helper: APR can step once per year if variable. */
function aprForMonth(startApr: number, bumpPerYear: number | undefined, monthIndexZero: number) {
  const yearIndex = Math.floor(monthIndexZero / 12);
  return startApr + (bumpPerYear ?? 0) * yearIndex;
}

/** Helper: subtract a small rollover drag when a product term completes (optional). */
function applyRolloverDrag(value: number, dragBps?: number): number {
  if (!dragBps) return value;
  const drag = (dragBps / 10_000) * value;
  return Math.max(0, value - drag);
}

/**
 * Advanced monthly simulator:
 * - Interest-only during draw period
 * - Repay period may amortize principal linearly (toggle)
 * - Variable APR (annual step bump)
 * - Investment compounds monthly; leftover yield split between payout and reinvest
 * - Product term shorter than horizon is "rolled" automatically (optional rollover drag)
 */
export function simulateAdvanced(
  heloc: HelocParams,
  inv: InvestmentParams,
  user: UserScenario
): SimResult {
  const months = Math.max(1, Math.round(user.horizonMonths));
  const points: SimPoint[] = [];

  let principalOutstanding = user.loanAmount;
  let portfolio = user.loanAmount; // start by investing the full draw
  let totalYield = 0;
  let totalPayments = 0;
  let totalPayout = 0;
  let totalReinv = 0;

  // Linear amortization (if enabled) across the repay window:
  const repayMonths = Math.max(0, Math.round(heloc.repayMonths));
  const drawMonths = Math.max(0, Math.round(heloc.drawMonths));
  const amortize = !!heloc.amortizeDuringRepay && repayMonths > 0;
  const linearPrincipalAmort =
    amortize && principalOutstanding > 0
      ? principalOutstanding / repayMonths
      : 0;

  const productTerm = inv.productTermMonths && inv.productTermMonths > 0 ? inv.productTermMonths : undefined;

  for (let m = 1; m <= months; m++) {
    const idx0 = m - 1;
    const inDraw = m <= drawMonths;
    const inRepay = !inDraw && m <= drawMonths + repayMonths;

    // APR & rates for this month
    const aprAnnual = aprForMonth(heloc.aprAnnualStart, heloc.aprAnnualChangePerYear, idx0);
    const iLoan = (aprAnnual / 100) / 12;
    const iPort = (inv.netApyAnnual / 100) / 12;

    // Portfolio grows first by investment return
    const monthlyYield = portfolio * iPort;

    // Loan payment for the month
    const interestDue = principalOutstanding * iLoan;
    const principalDue = inRepay && amortize
      ? Math.min(linearPrincipalAmort, principalOutstanding)
      : 0;
    const totalPayment = interestDue + principalDue;

    // Leftover after paying the loan this month
    const leftover = monthlyYield - totalPayment;

    // No-out-of-pocket guard
    if (user.noOutOfPocket && leftover < 0) {
      return {
        viable: false,
        reason:
          "At these inputs, monthly investment yield does not cover interest (and principal, if amortizing). Reduce amount or choose a higher-yield product.",
        points: [],
        totals: {
          totalYield: 0,
          totalPayments: 0,
          totalPayoutToUser: 0,
          totalReinvested: 0,
        },
        portfolioAtTerm: portfolio,
        finalPortfolioAfterPayoff: 0,
      };
    }

    // Split allocation of leftover: some paid out as income, some reinvested
    const reinvest = Math.max(0, leftover * user.reinvestSplit);
    const payout = Math.max(0, leftover - reinvest);

    // Update running values
    totalYield += monthlyYield;
    totalPayments += totalPayment;
    totalPayout += payout;
    totalReinv += reinvest;

    // Apply reinvestment after yield (end-of-month)
    portfolio = portfolio + reinvest;

    // Optional rollover drag if a product term completed this month
    if (productTerm && m % productTerm === 0) {
      portfolio = applyRolloverDrag(portfolio, inv.rolloverDragBps);
    }

    // Reduce principal if amortizing
    principalOutstanding = Math.max(0, principalOutstanding - principalDue);

    points.push({
      month: m,
      aprAnnual,
      paymentInterest: interestDue,
      paymentPrincipal: principalDue,
      totalPayment,
      monthlyYield,
      payoutToUser: payout,
      reinvested: reinvest,
      portfolio,
      principalOutstanding,
    });
  }

  const portfolioAtTerm = portfolio;
  // “Final Portfolio (after payoff)” = what remains if you paid off the outstanding principal from the portfolio
  const finalPortfolioAfterPayoff = Math.max(0, portfolioAtTerm - principalOutstanding);

  return {
    viable: true,
    points,
    totals: {
      totalYield: Math.round(totalYield),
      totalPayments: Math.round(totalPayments),
      totalPayoutToUser: Math.round(totalPayout),
      totalReinvested: Math.round(totalReinv),
    },
    portfolioAtTerm: Math.round(portfolioAtTerm),
    finalPortfolioAfterPayoff: Math.round(finalPortfolioAfterPayoff),
  };
}
