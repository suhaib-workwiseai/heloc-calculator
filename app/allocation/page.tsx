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
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";

import investmentsData from "@/data/investments.json";
import creditBands from "@/data/credit-bands.json";

type Investment = (typeof investmentsData)["investments"][number];
type BandKey = "excellent" | "good" | "fair" | "poor";

const ALL = (investmentsData as any).investments as Investment[];

function liquidityDays(liq: string): number {
  const s = liq.toLowerCase();
  if (s.includes("very")) return 365; // Very Low / Locked
  if (s.includes("low")) return 90;   // Low / Quarterly
  if (s.includes("high")) return 1;   // High
  if (s.includes("daily")) return 1;
  if (s.includes("monthly")) return 30;
  if (s.includes("quarterly")) return 90;
  if (s.includes("locked")) return 365;
  return 30;
}
function riskScore(r: string): number {
  const s = r.toLowerCase();
  if (s.includes("very")) return 4;
  if (s === "high") return 3;
  if (s === "medium" || s === "moderate") return 2;
  return 1; // low
}
function aprFromBand(band: BandKey): number {
  const rec = (creditBands as any)[band];
  return Number(rec?.baseAPR ?? 8.5);
}

// simple helper
function round1(n: number) { return Math.round(n * 10) / 10; }
function signed(n: number) { return (n >= 0 ? "+" : "") + round1(n); }

export default function AllocationPage() {
  // Defaults: 1 (MYP Global Income), 7 (Infrastructure), 5 (Private RE Credit)
  const [aId, setAId] = useState<string>("1");
  const [bId, setBId] = useState<string>("7");
  const [cId, setCId] = useState<string>("5");

  // Mode toggle: managed presets vs self-select sliders
  const [mode, setMode] = useState<"managed" | "self">("managed");

  // Sliders (used in Self mode); C is auto-fill
  const [wA, setWA] = useState<number>(50);
  const [wB, setWB] = useState<number>(30);
  const wC = Math.max(0, Math.min(100, 100 - wA - wB));

  const [band, setBand] = useState<BandKey>("good");
  const apr = aprFromBand(band);

  const a = ALL.find((x) => x.id === aId) ?? ALL[0];
  const b = ALL.find((x) => x.id === bId) ?? ALL[1];
  const c = ALL.find((x) => x.id === cId) ?? ALL[2];

  // Managed preset (mirrors your original defaults 50/30/20)
  const managedWeights = { A: 50, B: 30, C: 20 };

  // pick active weights
  const activeWA = mode === "managed" ? managedWeights.A : wA;
  const activeWB = mode === "managed" ? managedWeights.B : wB;
  const activeWC = mode === "managed" ? managedWeights.C : wC;

  const over = activeWA + activeWB > 100; // only relevant in self mode, but harmless

  const weighted = useMemo(() => {
    const w1 = activeWA / 100, w2 = activeWB / 100, w3 = activeWC / 100;
    const net =
      (a?.netReturn ?? 0) * w1 +
      (b?.netReturn ?? 0) * w2 +
      (c?.netReturn ?? 0) * w3;

    const term =
      (a?.termYears ?? 0) * w1 +
      (b?.termYears ?? 0) * w2 +
      (c?.termYears ?? 0) * w3;

    const liqDays =
      liquidityDays(a?.liquidity ?? "High") * w1 +
      liquidityDays(b?.liquidity ?? "High") * w2 +
      liquidityDays(c?.liquidity ?? "High") * w3;

    const risk =
      riskScore(a?.risk ?? "Medium") * w1 +
      riskScore(b?.risk ?? "Medium") * w2 +
      riskScore(c?.risk ?? "Medium") * w3;

    const liqLabel =
      liqDays <= 2 ? "Daily"
      : liqDays <= 35 ? "Monthly"
      : liqDays <= 120 ? "Quarterly"
      : "Locked";

    const spread = net - apr;

    return {
      net: round1(net),
      term: Math.max(1, Math.round(term)),
      liqDays: Math.round(liqDays),
      liqLabel,
      risk: round1(risk),
      spread: round1(spread),
    };
  }, [a, b, c, activeWA, activeWB, activeWC, apr]);

  const allocLabel = `${a?.name ?? "A"} ${activeWA}% / ${b?.name ?? "B"} ${activeWB}% / ${c?.name ?? "C"} ${activeWC}%`;

  // Page-level mailto for allocation
  const mailtoHref = useMemo(() => {
    const subject = encodeURIComponent("Email me this allocation plan")
    const body = encodeURIComponent(
      `Here's my mock allocation:

Allocation: ${allocLabel}
Weighted Net APY: ${weighted.net}%
Weighted Term: ${weighted.term}y
Weighted Liquidity: ${weighted.liqLabel} (${weighted.liqDays}d)
Weighted Risk: ${weighted.risk}/4

Estimated APR (from band ${band}): ${apr.toFixed(2)}%

Please send this plan to my email.`
    )
    return `mailto:hello@tappable.ai?subject=${subject}&body=${body}`
  }, [allocLabel, weighted, band, apr])

  return (
    <div className="container mx-auto px-4 py-12">
      <div className="max-w-6xl mx-auto space-y-8">
        <div className="text-center space-y-2">
          <h1 className="text-4xl font-bold">Allocation Builder</h1>
          <p className="text-muted-foreground">
            Mix 2–3 products. We’ll compute weighted net APY, term, liquidity, and risk — then send it to the Simulator.
          </p>

          {/* PAGE-LEVEL CONVERSION CTAs */}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <a
              className="inline-flex items-center rounded-md border px-3 py-2 text-sm hover:bg-muted"
              href="https://example.typeform.com/to/demo"
              target="_blank"
              rel="noreferrer"
            >
              Join Waitlist
            </a>
            <a
              className="inline-flex items-center rounded-md border px-3 py-2 text-sm hover:bg-muted"
              href="https://calendly.com/example/30min"
              target="_blank"
              rel="noreferrer"
            >
              Talk to Advisor
            </a>
            <a
              className="inline-flex items-center rounded-md border px-3 py-2 text-sm hover:bg-muted"
              href={mailtoHref}
            >
              Email me this plan
            </a>
          </div>
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          {/* Left: pick products */}
          <Card className="lg:col-span-1">
            <CardHeader>
              <CardTitle>Choose Products</CardTitle>
              <CardDescription>Pick three, then adjust weights.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Select value={aId} onValueChange={setAId}>
                <Label className="mb-1 block">Slot A</Label>
                <SelectTrigger><SelectValue placeholder="Product A" /></SelectTrigger>
                <SelectContent>
                  {ALL.map(p => (<SelectItem key={p.id} value={p.id}>{p.name} ({p.netReturn}%)</SelectItem>))}
                </SelectContent>
              </Select>

              <Select value={bId} onValueChange={setBId}>
                <Label className="mb-1 block">Slot B</Label>
                <SelectTrigger><SelectValue placeholder="Product B" /></SelectTrigger>
                <SelectContent>
                  {ALL.map(p => (<SelectItem key={p.id} value={p.id}>{p.name} ({p.netReturn}%)</SelectItem>))}
                </SelectContent>
              </Select>

              <Select value={cId} onValueChange={setCId}>
                <Label className="mb-1 block">Slot C</Label>
                <SelectTrigger><SelectValue placeholder="Product C" /></SelectTrigger>
                <SelectContent>
                  {ALL.map(p => (<SelectItem key={p.id} value={p.id}>{p.name} ({p.netReturn}%)</SelectItem>))}
                </SelectContent>
              </Select>

              <div className="pt-2 border-t">
                <Label className="mb-1 block">Credit Band (sets APR)</Label>
                <Select value={band} onValueChange={(v) => setBand(v as BandKey)}>
                  <SelectTrigger><SelectValue placeholder="Credit band" /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(creditBands as any).map(([key, rec]: any) => (
                      <SelectItem key={key} value={key}>
                        {rec.label} — est. APR {Number(rec.baseAPR).toFixed(2)}%
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          {/* Middle: weights (Managed vs Self) */}
          <Card className="lg:col-span-1">
            <CardHeader>
              <CardTitle>Weights</CardTitle>
              <CardDescription>Use Managed preset or Self-Select sliders.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              {/* Toggle */}
              <div className="inline-flex rounded-md border p-1">
                <button
                  className={`px-3 py-1 rounded ${mode === "managed" ? "bg-primary text-primary-foreground" : ""}`}
                  onClick={() => setMode("managed")}
                  type="button"
                >
                  Managed (preset)
                </button>
                <button
                  className={`px-3 py-1 rounded ${mode === "self" ? "bg-primary text-primary-foreground" : ""}`}
                  onClick={() => setMode("self")}
                  type="button"
                >
                  Self-Select
                </button>
              </div>

              {/* Sliders */}
              <div className={`${mode === "self" ? "" : "opacity-60 pointer-events-none"}`}>
                <WeightRow label={`A — ${a?.name ?? "-"}`} value={wA} onChange={setWA} />
                <WeightRow label={`B — ${b?.name ?? "-"}`} value={wB} onChange={setWB} />
                <div className="mt-3">
                  <div className="flex items-center justify-between">
                    <Label>{`C — ${c?.name ?? "-"}`}</Label>
                    <span className="text-sm font-medium">{wC}%</span>
                  </div>
                  <div className="text-xs text-muted-foreground">Auto = 100% − A − B</div>
                </div>
              </div>

              {mode === "self" && over && (
                <Alert variant="destructive">
                  <AlertDescription>Weights exceed 100%. Reduce A or B so C stays ≥ 0.</AlertDescription>
                </Alert>
              )}

              <div className="text-xs text-muted-foreground pt-1">
                Tip: Keep some % in higher-liquidity ETFs to reduce average liquidity days.
              </div>
            </CardContent>
          </Card>

          {/* Right: result */}
          <Card className="lg:col-span-1">
          <CardHeader>
              <CardTitle>Allocation Summary</CardTitle>
              <CardDescription>Computed vs your estimated APR.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <Kpi label="Weighted Net APY" value={`${weighted.net}%`} accent />
                <Kpi label="Est. APR" value={`${apr.toFixed(2)}%`} />
                <Kpi label="Spread" value={`${signed(weighted.spread)}%`} badge />
                <Kpi label="Weighted Term" value={`${weighted.term}y`} />
                <Kpi label="Weighted Liquidity" value={`${weighted.liqLabel} (${weighted.liqDays}d)`} />
                <Kpi label="Weighted Risk" value={`${weighted.risk}/4`} />
              </div>

              <div className="rounded-md border p-3 text-xs">
                <div className="font-medium mb-1">Allocation</div>
                <div className="space-y-1">
                  <div>A — {a?.name} <span className="font-medium">{activeWA}%</span></div>
                  <div>B — {b?.name} <span className="font-medium">{activeWB}%</span></div>
                  <div>C — {c?.name} <span className="font-medium">{activeWC}%</span></div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <Link
                  href={{
                    pathname: "/simulate",
                    query: {
                      net: weighted.net,
                      term: weighted.term,
                      alloc: `${a?.name ?? "A"} ${activeWA}% / ${b?.name ?? "B"} ${activeWB}% / ${c?.name ?? "C"} ${activeWC}%`,
                      band,
                      apr: apr.toFixed(2),
                    },
                  }}
                  className="flex-1"
                >
                  <Button className="w-full" disabled={mode === "self" && over}>
                    Use This Allocation in Simulator
                  </Button>
                </Link>
                <Badge variant="secondary" className="h-9 flex items-center">Mock</Badge>
              </div>

              {/* CARD-LEVEL CONVERSION CTAs */}
              <div className="flex flex-wrap gap-2">
                <a
                  className="inline-flex items-center rounded-md border px-3 py-2 text-sm hover:bg-muted"
                  href="https://example.typeform.com/to/demo"
                  target="_blank"
                  rel="noreferrer"
                >
                  Join Waitlist
                </a>
                <a
                  className="inline-flex items-center rounded-md border px-3 py-2 text-sm hover:bg-muted"
                  href="https://calendly.com/example/30min"
                  target="_blank"
                  rel="noreferrer"
                >
                  Talk to Advisor
                </a>
                <a
                  className="inline-flex items-center rounded-md border px-3 py-2 text-sm hover:bg-muted"
                  href={mailtoHref}
                >
                  Email me this plan
                </a>
              </div>

              <p className="text-xs text-muted-foreground">
                This is an educational allocation builder. Actual allocations would be implemented via a custodian.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function WeightRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between">
        <Label>{label}</Label>
        <span className="text-sm font-medium">{value}%</span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full"
      />
    </div>
  );
}

function Kpi({ label, value, accent, badge }: { label: string; value: string; accent?: boolean; badge?: boolean }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      {badge ? (
        <div className="mt-1">
          <Badge variant={value.startsWith("-") ? "destructive" : "default"}>{value}</Badge>
        </div>
      ) : (
        <p className={`text-xl font-bold ${accent ? "text-accent" : ""}`}>{value}</p>
      )}
    </div>
  );
}
