"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";

import creditBands from "@/data/credit-bands.json";

type BandKey = "excellent" | "good" | "fair" | "poor";
const TERM_OPTIONS = [2, 3, 4, 5, 6, 7, 8, 9, 10];

function aprFromBand(band: BandKey | null | undefined): number | null {
  if (!band) return null;
  const rec = (creditBands as any)[band];
  return rec ? Number(rec.baseAPR) : null;
}

export default function PrequalPage() {
  // Form state
  const [homeValue, setHomeValue] = useState<number>(850_000);
  const [mortgageBalance, setMortgageBalance] = useState<number>(500_000);
  const [desiredAmount, setDesiredAmount] = useState<number>(120_000);
  const [band, setBand] = useState<BandKey>("good");
  const [termYears, setTermYears] = useState<number>(3);

  const apr = useMemo(() => aprFromBand(band) ?? 8.5, [band]);
  const ltv = useMemo(
    () => (homeValue > 0 ? (mortgageBalance / homeValue) * 100 : 0),
    [homeValue, mortgageBalance]
  );
  const maxAt80 = useMemo(
    () => Math.max(0, 0.8 * homeValue - mortgageBalance),
    [homeValue, mortgageBalance]
  );
  const eligible = Math.max(0, Math.min(desiredAmount, Math.floor(maxAt80)));
  const requestedOverCap = desiredAmount > maxAt80;

  const cltvAfterRequested = useMemo(() => {
    if (homeValue <= 0) return 0;
    return ((mortgageBalance + desiredAmount) / homeValue) * 100;
  }, [homeValue, mortgageBalance, desiredAmount]);

  const cltvAfterEligible = useMemo(() => {
    if (homeValue <= 0) return 0;
    return ((mortgageBalance + eligible) / homeValue) * 100;
  }, [homeValue, mortgageBalance, eligible]);

  const money = (n: number) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 0,
    }).format(n);
  const pct1 = (n: number) =>
    new Intl.NumberFormat("en-US", {
      maximumFractionDigits: 1,
      minimumFractionDigits: 1,
    }).format(n) + "%";

  return (
    <div className="container mx-auto px-4 py-12">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="text-center space-y-3">
          <h1 className="text-4xl font-bold">Pre-Qualification (Mock)</h1>
          <p className="text-muted-foreground text-lg">
            Quick, private eligibility check. No credit pull, no submission — purely educational.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Left: Form */}
          <Card>
            <CardHeader>
              <CardTitle>Your Home & Borrowing</CardTitle>
              <CardDescription>We cap at 80% CLTV for safety.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="homeValue">Home Value</Label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                  <Input
                    id="homeValue"
                    type="number"
                    className="pl-7"
                    value={homeValue}
                    onChange={(e) => setHomeValue(Number(e.target.value))}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="mortgage">Mortgage Balance</Label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                  <Input
                    id="mortgage"
                    type="number"
                    className="pl-7"
                    value={mortgageBalance}
                    onChange={(e) => setMortgageBalance(Number(e.target.value))}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Current LTV: <span className="font-medium">{pct1(ltv)}</span>
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="desired">Desired Amount</Label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                  <Input
                    id="desired"
                    type="number"
                    className="pl-7"
                    value={desiredAmount}
                    onChange={(e) => setDesiredAmount(Number(e.target.value))}
                  />
                </div>
                {requestedOverCap && (
                  <Alert className="mt-2" variant="destructive">
                    <AlertDescription>
                      Requested pushes CLTV to {pct1(cltvAfterRequested)}. Max at 80% CLTV is{" "}
                      <span className="font-semibold">{money(maxAt80)}</span>. We’ll pre-qual you at that level.
                    </AlertDescription>
                  </Alert>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label>Credit Band (sets APR)</Label>
                  <Select value={band} onValueChange={(v) => setBand(v as BandKey)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select band" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(creditBands as any).map(([key, rec]: any) => (
                        <SelectItem key={key} value={key}>
                          {rec.label} — est. APR {Number(rec.baseAPR).toFixed(2)}%
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Target Term</Label>
                  <Select value={String(termYears)} onValueChange={(v) => setTermYears(Number(v))}>
                    <SelectTrigger>
                      <SelectValue placeholder="Years" />
                    </SelectTrigger>
                    <SelectContent>
                      {TERM_OPTIONS.map((y) => (
                        <SelectItem key={y} value={String(y)}>
                          {y}y
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Right: Result */}
          <Card className="border-emerald-200/60">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <span>Pre-Qualification Result</span>
                <Badge variant="secondary">Mock</Badge>
              </CardTitle>
              <CardDescription>Based on 80% CLTV cap and your credit band.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-muted-foreground">Eligible Up To</p>
                  <p className="text-2xl font-bold">{money(maxAt80)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Pre-Qual Amount</p>
                  <p className="text-2xl font-bold text-accent">{money(eligible)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Estimated APR</p>
                  <p className="text-2xl font-bold">{apr?.toFixed(2)}%</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">CLTV @ Eligible</p>
                  <p className="text-2xl font-bold">{pct1(cltvAfterEligible)}</p>
                </div>
              </div>

              <DetailsBreakdown
                homeValue={homeValue}
                mortgageBalance={mortgageBalance}
                desiredAmount={desiredAmount}
                maxAt80={maxAt80}
                cltvDesired={cltvAfterRequested}
              />

              {/* NEW: Reasoning (mock) */}
              <PrequalReasoning
                band={band}
                apr={apr ?? 8.5}
                ltvNow={ltv}
                cltvAtEligible={cltvAfterEligible}
                desiredAmount={desiredAmount}
                eligible={eligible}
                // mock income/debts; adjust later if you collect them
                incomeMonthly={8000}
                debtsMonthly={1200}
              />

              <div className="flex flex-wrap gap-2 pt-2">
                <Link
                  href={{
                    pathname: "/products",
                    query: {
                      amt: eligible,
                      band,
                      apr: apr?.toFixed(2),
                      term: termYears,
                    },
                  }}
                >
                  <Button>Continue to Investment Options</Button>
                </Link>

                <Link
                  href={{
                    pathname: "/simulate",
                    query: {
                      apr: apr?.toFixed(2),
                      term: termYears,
                      amt: eligible,
                      band,
                    },
                  }}
                >
                  <Button variant="outline">Open Simulator</Button>
                </Link>
              </div>

              <p className="text-xs text-muted-foreground">
                * Educational pre-qualification — no credit pull, no commitment. Real offers require lender review.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

/** collapsible-ish detail without extra deps (simple toggle state) */
function DetailsBreakdown({
  homeValue,
  mortgageBalance,
  desiredAmount,
  maxAt80,
  cltvDesired,
}: {
  homeValue: number;
  mortgageBalance: number;
  desiredAmount: number;
  maxAt80: number;
  cltvDesired: number;
}) {
  const [open, setOpen] = useState(false);
  const money = (n: number) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
  const pct1 = (n: number) =>
    new Intl.NumberFormat("en-US", { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(n) + "%";

  const ltvNow = homeValue > 0 ? (mortgageBalance / homeValue) * 100 : 0;

  return (
    <div className="rounded-lg border p-3">
      <button
        className="text-sm font-medium hover:underline"
        onClick={() => setOpen((v) => !v)}
        type="button"
      >
        {open ? "Hide" : "View"} breakdown
      </button>

      {open && (
        <div className="mt-3 text-sm space-y-1">
          <div className="flex justify-between">
            <span>Home Value</span>
            <span className="font-medium">{money(homeValue)}</span>
          </div>
          <div className="flex justify-between">
            <span>Mortgage Balance</span>
            <span className="font-medium">{money(mortgageBalance)}</span>
          </div>
          <div className="flex justify-between">
            <span>LTV (current)</span>
            <span className="font-medium">{pct1(ltvNow)}</span>
          </div>
          <div className="flex justify-between">
            <span>80% CLTV Cap (max draw)</span>
            <span className="font-medium">{money(maxAt80)}</span>
          </div>
          <div className="flex justify-between">
            <span>Requested CLTV (with desired)</span>
            <span className="font-medium">{pct1(cltvDesired)}</span>
          </div>
        </div>
      )}
    </div>
  );
}

function PrequalReasoning({
  band,
  apr,
  ltvNow,
  cltvAtEligible,
  desiredAmount,
  eligible,
  incomeMonthly,
  debtsMonthly,
}: {
  band: "excellent" | "good" | "fair" | "poor";
  apr: number;
  ltvNow: number;
  cltvAtEligible: number;
  desiredAmount: number;
  eligible: number;
  incomeMonthly: number;
  debtsMonthly: number;
}) {
  const [open, setOpen] = useState(false);

  const bandLabel =
    band === "excellent" ? "Excellent (760+)" :
    band === "good" ? "Good (700–759)" :
    band === "fair" ? "Fair (640–699)" : "Poor (≤639)";

  // Mock DTI: (existing debts + estimated IO payment) / income
  const estMonthlyInterest = (apr / 100) * eligible / 12;
  const dti = incomeMonthly > 0 ? ((debtsMonthly + estMonthlyInterest) / incomeMonthly) * 100 : 0;

  const money = (n: number) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
  const pct1 = (n: number) =>
    new Intl.NumberFormat("en-US", { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(n) + "%";

  return (
    <div className="rounded-lg border p-3">
      <button
        className="text-sm font-medium hover:underline"
        onClick={() => setOpen((v) => !v)}
        type="button"
      >
        {open ? "Hide" : "Show"} reasoning (mock)
      </button>

      {open && (
        <div className="mt-3 space-y-2 text-sm">
          <div className="flex justify-between">
            <span>Credit tier → APR</span>
            <span className="font-medium">{bandLabel} → {apr.toFixed(2)}%</span>
          </div>
          <div className="flex justify-between">
            <span>Safety cap</span>
            <span className="font-medium">Max 80% CLTV (you’d be at {pct1(cltvAtEligible)})</span>
          </div>
          <div className="flex justify-between">
            <span>Requested vs pre-qual</span>
            <span className="font-medium">{money(desiredAmount)} requested → {money(eligible)} pre-qual</span>
          </div>
          <div className="flex justify-between">
            <span>Mock DTI w/ interest-only</span>
            <span className="font-medium">{pct1(dti)} (income {money(incomeMonthly)}/mo)</span>
          </div>
          <p className="text-xs text-muted-foreground">
            Notes: APR from band table; CLTV capped at 80% for safety. DTI is illustrative only (no credit pull).
          </p>
        </div>
      )}
    </div>
  );
}
