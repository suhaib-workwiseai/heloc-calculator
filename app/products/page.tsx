"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from "@/components/ui/select"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"

import investmentsData from "@/data/investments.json"
import creditBands from "@/data/credit-bands.json"
import { evaluateSuitability, type RiskTolerance } from "@/lib/suitability"

type BandKey = "excellent" | "good" | "fair" | "poor"
type Investment = (typeof investmentsData)["investments"][number]

function aprFromBand(band: BandKey, table: any): number {
  const rec = table?.[band]
  return Number(rec?.baseAPR ?? 8.5)
}
function riskColor(risk: string) {
  switch (risk.toLowerCase()) {
    case "low":
      return "text-green-600"
    case "medium":
      return "text-yellow-600"
    case "high":
      return "text-orange-600"
    case "very high":
      return "text-red-600"
    default:
      return "text-muted-foreground"
  }
}
function badgeVariant(status: "fit" | "caution" | "not_fit") {
  return status === "fit" ? "default" : status === "caution" ? "secondary" : "destructive"
}
function badgeLabel(status: "fit" | "caution" | "not_fit") {
  return status === "fit" ? "✅ Fit" : status === "caution" ? "⚠️ Marginal" : "❌ Not Viable"
}
const TERM_OPTIONS = [2, 3, 4, 5, 6, 7, 8, 9, 10]
const RISK_OPTIONS = ["Low", "Medium", "High", "Very High"]

export default function ProductsPage() {
  const qp = useSearchParams()

  // Query param fallbacks (so links from / carry context)
  const qpBand = (qp.get("band") as BandKey | null) ?? null
  const qpApr = qp.get("apr")
  const qpTerm = qp.get("term")
  const qpAmt = qp.get("amt")
  const qpAcc = qp.get("acc") // "yes" | "no"
  const qpRisk = (qp.get("risk") as RiskTolerance | null) ?? null

  // User context controls (affect suitability)
  const [band, setBand] = useState<BandKey>(qpBand ?? "good")
  const [termYears, setTermYears] = useState<number>(qpTerm ? Number(qpTerm) : 3)
  const [loanAPR, setLoanAPR] = useState<number>(qpApr ? Number(qpApr) : aprFromBand(qpBand ?? "good", creditBands))
  const [riskTolerance, setRiskTolerance] = useState<RiskTolerance>(qpRisk ?? "Moderate")
  const [isAccredited, setIsAccredited] = useState<boolean>(qpAcc === "yes")
  const loanAmount = qpAmt ? Number(qpAmt) : undefined

  // Catalog filters (affect which products are shown)
  const [fRisk, setFRisk] = useState<string>("all")
  const [fLiq, setFLiq] = useState<string>("all")
  const [fTerm, setFTerm] = useState<number | "all">("all")
  const [fAccr, setFAccr] = useState<"all" | "yes" | "no">("all")

  // Auto-update APR when band changes
  const computedAPR = useMemo(() => aprFromBand(band, creditBands), [band])
  const apr = computedAPR || loanAPR

  const items = (investmentsData as any).investments as Investment[]

  // Derive Liquidity options from data so the filter always matches the JSON
  const LIQ_OPTIONS = useMemo(() => Array.from(new Set(items.map((p) => String(p.liquidity)))), [items])

  // Case-insensitive filter helpers
  const eq = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

  // Apply catalog filters for the main grid
  const filtered = useMemo(() => {
    return items.filter((p) => {
      if (fRisk !== "all" && !eq(p.risk, fRisk)) return false
      if (fLiq !== "all" && !eq(p.liquidity, fLiq)) return false
      if (fTerm !== "all" && p.termYears !== fTerm) return false
      if (fAccr !== "all" && (p.accredited ? "yes" : "no") !== fAccr) return false
      return true
    })
  }, [items, fRisk, fLiq, fTerm, fAccr])

  // Score EVERYTHING (ignores catalog filters) for Top 3 Fits
  const scoredAll = useMemo(() => {
    return items
      .map((p) => {
        const suit = evaluateSuitability(
          { netReturn: p.netReturn, risk: p.risk, accredited: p.accredited as boolean, termYears: p.termYears },
          { loanAPR: apr, loanAmount, termYears, isAccredited, riskTolerance },
        )
        return { p, suit }
      })
      .sort((a, b) => b.suit.spread - a.suit.spread)
  }, [items, apr, loanAmount, termYears, isAccredited, riskTolerance])

  // Top 3 Fits from the full (unfiltered) ranking
  const top3 = useMemo(() => scoredAll.filter((x) => x.suit.status !== "not_fit").slice(0, 3), [scoredAll])

  // Score & sort the FILTERED list for the main catalog grid
  const scored = useMemo(() => {
    return filtered
      .map((p) => {
        const suit = evaluateSuitability(
          { netReturn: p.netReturn, risk: p.risk, accredited: p.accredited as boolean, termYears: p.termYears },
          { loanAPR: apr, loanAmount, termYears, isAccredited, riskTolerance },
        )
        return { p, suit }
      })
      .sort((a, b) => b.suit.spread - a.suit.spread)
  }, [filtered, apr, loanAmount, termYears, isAccredited, riskTolerance])

  const fmt = (n: number, d = 1) =>
    new Intl.NumberFormat("en-US", { maximumFractionDigits: d, minimumFractionDigits: d }).format(n)

  return (
    <div className="container mx-auto px-4 py-12">
      <div className="max-w-7xl mx-auto space-y-8">
        <div className="text-center space-y-5">
          <h1 className="text-4xl md:text-5xl font-bold text-balance tracking-tight">Investment Products</h1>
          <p className="text-lg text-muted-foreground text-balance max-w-3xl mx-auto leading-relaxed">
            We show everything, then gray out items that aren't a match for your situation—with reasons.
          </p>
        </div>

        {/* Controls toolbar */}
        <section className="mx-auto max-w-7xl">
          <div className="grid gap-6 md:grid-cols-3">
            {/* Borrowing Context */}
            <Card className="md:col-span-2 border-2 border-border/50 shadow-lg shadow-black/5">
              <CardHeader className="pb-4">
                <CardTitle className="text-xl font-bold">Your Borrowing Context</CardTitle>
                <CardDescription className="text-base">
                  These inputs change spreads, badges, and Top 3 picks.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* Credit Band */}
                  <div>
                    <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
                      Credit Band (sets APR)
                    </div>
                    <Select value={band} onValueChange={(v) => setBand(v as BandKey)}>
                      <SelectTrigger className="h-11 border-2">
                        <SelectValue placeholder="Select credit band" />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(creditBands as any).map(([key, rec]: any) => (
                          <SelectItem key={key} value={key}>
                            {rec.label} — {Number(rec.baseAPR).toFixed(2)}%
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Target Term */}
                  <div>
                    <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
                      Target Term
                    </div>
                    <Select value={String(termYears)} onValueChange={(v) => setTermYears(Number(v))}>
                      <SelectTrigger className="h-11 border-2">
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

                  {/* Risk Tolerance */}
                  <div>
                    <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
                      Risk Tolerance
                    </div>
                    <Select value={riskTolerance} onValueChange={(v) => setRiskTolerance(v as RiskTolerance)}>
                      <SelectTrigger className="h-11 border-2">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Low">Low</SelectItem>
                        <SelectItem value="Moderate">Moderate</SelectItem>
                        <SelectItem value="High">High</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Accredited? */}
                  <div>
                    <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
                      Accredited?
                    </div>
                    <Select value={isAccredited ? "yes" : "no"} onValueChange={(v) => setIsAccredited(v === "yes")}>
                      <SelectTrigger className="h-11 border-2">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="no">No</SelectItem>
                        <SelectItem value="yes">Yes</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* APR readout */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 px-4 py-3 rounded-lg bg-primary/5 border border-primary/20">
                  <div className="text-sm text-muted-foreground">
                    Based on <span className="font-semibold capitalize text-foreground">{band}</span> band.
                  </div>
                  <div className="text-sm">
                    <span className="text-muted-foreground mr-2">Estimated Loan APR:</span>
                    <span className="text-lg font-bold text-primary align-middle">{apr.toFixed(2)}%</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Catalog Filters */}
            <Card className="border-2 border-border/50 shadow-lg shadow-black/5">
              <CardHeader className="pb-4">
                <CardTitle className="text-xl font-bold">Catalog Filters</CardTitle>
                <CardDescription className="text-base">Narrow the grid (doesn't affect Top 3).</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Risk */}
                <div>
                  <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Risk</div>
                  <Select value={fRisk} onValueChange={setFRisk}>
                    <SelectTrigger className="h-11 border-2">
                      <SelectValue placeholder="All" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All</SelectItem>
                      {RISK_OPTIONS.map((r) => (
                        <SelectItem key={r} value={r}>
                          {r}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Liquidity */}
                <div>
                  <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
                    Liquidity
                  </div>
                  <Select value={fLiq} onValueChange={setFLiq}>
                    <SelectTrigger className="h-11 border-2">
                      <SelectValue placeholder="All" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All</SelectItem>
                      {LIQ_OPTIONS.map((l) => (
                        <SelectItem key={l} value={l}>
                          {l}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Term */}
                <div>
                  <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Term</div>
                  <Select value={String(fTerm)} onValueChange={(v) => setFTerm(v === "all" ? "all" : Number(v))}>
                    <SelectTrigger className="h-11 border-2">
                      <SelectValue placeholder="All" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All</SelectItem>
                      {TERM_OPTIONS.map((y) => (
                        <SelectItem key={y} value={String(y)}>
                          {y}y
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Accredited requirement */}
                <div>
                  <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
                    Accredited Requirement
                  </div>
                  <Select value={fAccr} onValueChange={(v) => setFAccr(v as any)}>
                    <SelectTrigger className="h-11 border-2">
                      <SelectValue placeholder="All" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All</SelectItem>
                      <SelectItem value="yes">Requires</SelectItem>
                      <SelectItem value="no">Not Required</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* Top 3 Fits (from full catalog, regardless of filters) */}
        <div className="mx-auto max-w-5xl">
          <h2 className="text-2xl font-bold mb-5">Top 3 Fits</h2>

          {top3.length > 0 ? (
            <div className="grid md:grid-cols-3 gap-5">
              {top3.map(({ p, suit }) => (
                <Card
                  key={p.id}
                  className="border-2 border-primary/20 shadow-lg shadow-primary/10 hover:shadow-xl hover:shadow-primary/15 transition-all hover:-translate-y-1 bg-gradient-to-br from-card to-primary/5"
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="text-base leading-tight font-bold">{p.name}</CardTitle>
                      <Badge variant={badgeVariant(suit.status)} className="shrink-0 font-semibold text-xs">
                        {badgeLabel(suit.status)}
                      </Badge>
                    </div>
                    <CardDescription className="text-sm font-medium">
                      Spread: <span className="text-primary font-bold">{(p.netReturn - apr).toFixed(1)}%</span>
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="text-sm space-y-2">
                      <div className="flex justify-between py-1.5 border-b border-border/50">
                        <span className="text-muted-foreground font-medium">Risk:</span>
                        <span className={`font-semibold ${riskColor(p.risk)}`}>{p.risk}</span>
                      </div>
                      <div className="flex justify-between py-1.5 border-b border-border/50">
                        <span className="text-muted-foreground font-medium">Liquidity:</span>
                        <span className="font-semibold">{p.liquidity}</span>
                      </div>
                      <div className="flex justify-between py-1.5">
                        <span className="text-muted-foreground font-medium">Term:</span>
                        <span className="font-semibold">{p.termYears}y</span>
                      </div>
                    </div>

                    {/* Details + Simulate row */}
                    <div className="flex gap-2 pt-2">
                      <Dialog>
                        <DialogTrigger asChild>
                          <Button variant="outline" className="flex-1 h-10 font-semibold border-2 bg-transparent">
                            Details
                          </Button>
                        </DialogTrigger>
                        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
                          <DialogHeader>
                            <DialogTitle className="text-xl">{p.name}</DialogTitle>
                          </DialogHeader>
                          <ProductDetailsContent p={p} />
                          <div className="pt-2 flex gap-2">
                            <Link href={{ pathname: "/products/" + p.id }}>
                              <Button variant="ghost">Open full page</Button>
                            </Link>
                            <Link
                              href={{
                                pathname: "/simulate",
                                query: { product: p.id, band, apr: apr.toFixed(2), term: termYears },
                              }}
                              className="flex-1"
                            >
                              <Button className="w-full" disabled={suit.status === "not_fit"}>
                                Simulate
                              </Button>
                            </Link>
                            {"managerContact" in p ? (
                              <a href={(p as any).managerContact as string}>
                                <Button variant="outline">Talk to Advisor</Button>
                              </a>
                            ) : (
                              <a href={`mailto:hello@tappable.ai?subject=Inquiry%3A%20${encodeURIComponent(p.name)}`}>
                                <Button variant="outline">Talk to Advisor</Button>
                              </a>
                            )}
                          </div>
                        </DialogContent>
                      </Dialog>

                      <Link
                        href={{
                          pathname: "/simulate",
                          query: { product: p.id, band, apr: apr.toFixed(2), term: termYears },
                        }}
                        className="flex-1"
                      >
                        <Button
                          className="w-full h-10 font-semibold shadow-lg shadow-primary/25"
                          disabled={suit.status === "not_fit"}
                        >
                          Simulate
                        </Button>
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            // Empty state: show closest by spread
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">No clear fits at this APR</CardTitle>
                <CardDescription className="text-sm">
                  Try a different credit band, smaller loan amount, or longer term. Here are the closest matches by
                  spread:
                </CardDescription>
              </CardHeader>
              <CardContent className="grid md:grid-cols-3 gap-3">
                {scoredAll.slice(0, 3).map(({ p }) => (
                  <Link
                    key={p.id}
                    href={{
                      pathname: "/simulate",
                      query: { product: p.id, band, apr: apr.toFixed(2), term: termYears },
                    }}
                  >
                    <Button variant="outline" className="w-full justify-between bg-transparent">
                      {p.name}
                      <span className="text-xs opacity-70 ml-2">{(p.netReturn - apr).toFixed(1)}% spread</span>
                    </Button>
                  </Link>
                ))}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Full Catalog with suitability */}
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {scored.map(({ p, suit }) => {
            const spread = p.netReturn - apr
            const dim = suit.status === "not_fit"
            return (
              <Card
                key={p.id}
                className={`border-2 border-border/50 shadow-lg shadow-black/5 hover:shadow-xl hover:shadow-black/10 transition-all hover:-translate-y-1 ${dim ? "opacity-50" : ""}`}
              >
                <CardHeader className="pb-4">
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="text-lg leading-tight font-bold">{p.name}</CardTitle>
                    <Badge variant={badgeVariant(suit.status)} className="shrink-0 font-semibold">
                      {badgeLabel(suit.status)}
                    </Badge>
                  </div>
                  {p.description && (
                    <CardDescription className="text-sm leading-relaxed">{p.description}</CardDescription>
                  )}
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl bg-primary/10 border-2 border-primary/20">
                      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">
                        Net Return
                      </p>
                      <p className="text-3xl font-bold text-primary">{p.netReturn}%</p>
                    </div>
                    <div className="p-4 rounded-xl bg-muted/50 border-2 border-border">
                      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Term</p>
                      <p className="text-3xl font-bold">{p.termYears}y</p>
                    </div>
                  </div>

                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between py-2 border-b border-border/50">
                      <span className="text-muted-foreground font-medium">Liquidity:</span>
                      <span className="font-semibold">{p.liquidity}</span>
                    </div>
                    <div className="flex justify-between py-2 border-b border-border/50">
                      <span className="text-muted-foreground font-medium">Risk:</span>
                      <span className={`font-semibold ${riskColor(p.risk)}`}>{p.risk}</span>
                    </div>
                    <div className="flex justify-between py-2 border-b border-border/50">
                      <span className="text-muted-foreground font-medium">Accredited:</span>
                      <span className="font-semibold">{p.accredited ? "Required" : "Not Required"}</span>
                    </div>
                    <div className="flex justify-between py-2">
                      <span className="text-muted-foreground font-medium">Spread vs APR:</span>
                      <span className="font-bold text-primary">{fmt(spread, 1)}%</span>
                    </div>
                  </div>

                  {suit.reasons.length > 0 && (
                    <ul className="list-disc ml-5 text-xs text-muted-foreground space-y-1">
                      {suit.reasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  )}

                  {/* Details + Simulate row (with Talk to Advisor, no Email) */}
                  <div className="flex gap-2 pt-2">
                    <Dialog>
                      <DialogTrigger asChild>
                        <Button variant="outline" className="flex-1 h-10 font-semibold border-2 bg-transparent">
                          Details
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
                        <DialogHeader>
                          <DialogTitle className="text-xl">{p.name}</DialogTitle>
                        </DialogHeader>

                        {/* Shared details */}
                        <ProductDetailsContent p={p} />

                        <div className="pt-2 flex gap-2">
                          <Link href={{ pathname: "/products/" + p.id }}>
                            <Button variant="ghost">Open full page</Button>
                          </Link>
                          <Link
                            href={{
                              pathname: "/simulate",
                              query: { product: p.id, band, apr: apr.toFixed(2), term: termYears },
                            }}
                            className="flex-1"
                          >
                            <Button className="w-full" disabled={suit.status === "not_fit"}>
                              Simulate
                            </Button>
                          </Link>
                          {"managerContact" in p ? (
                            <a href={(p as any).managerContact as string}>
                              <Button variant="outline">Talk to Advisor</Button>
                            </a>
                          ) : (
                            <a href={`mailto:hello@tappable.ai?subject=Inquiry%3A%20${encodeURIComponent(p.name)}`}>
                              <Button variant="outline">Talk to Advisor</Button>
                            </a>
                          )}
                        </div>
                      </DialogContent>
                    </Dialog>

                    <Link
                      href={{
                        pathname: "/simulate",
                        query: { product: p.id, band, apr: apr.toFixed(2), term: termYears },
                      }}
                      className="flex-1"
                    >
                      <Button
                        variant="outline"
                        className="w-full h-10 font-semibold border-2 hover:bg-primary hover:text-primary-foreground hover:border-primary transition-all bg-transparent"
                        disabled={suit.status === "not_fit"}
                      >
                        Simulate Returns
                      </Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>

        <p className="text-xs text-muted-foreground text-center">
          * We gray out products that aren't a fit and explain why. Educational demo; not investment advice.
        </p>
      </div>
    </div>
  )
}

/** Shared details content used by both Top 3 and Full Catalog dialogs. */
function ProductDetailsContent({ p }: { p: Investment }) {
  return (
    <div className="space-y-3 text-sm">
      {p.description && <p className="text-muted-foreground">{p.description}</p>}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <span className="text-muted-foreground">Category:</span>{" "}
          <span className="font-medium">{p.category}</span>
        </div>
        <div>
          <span className="text-muted-foreground">Manager:</span>{" "}
          <span className="font-medium">{p.manager}</span>
        </div>

        <div>
          <span className="text-muted-foreground">Gross Return:</span>{" "}
          <span className="font-medium">{p.grossReturn}%</span>
        </div>
        <div>
          <span className="text-muted-foreground">Net Return:</span>{" "}
          <span className="font-medium">{p.netReturn}%</span>
        </div>

        {"mgmtFeeBps" in p && (
          <div>
            <span className="text-muted-foreground">Mgmt Fee:</span>{" "}
            <span className="font-medium">{(p as any).mgmtFeeBps} bps</span>
          </div>
        )}
        {"otherFeesBps" in p && (
          <div>
            <span className="text-muted-foreground">Other Fees:</span>{" "}
            <span className="font-medium">{(p as any).otherFeesBps} bps</span>
          </div>
        )}
        {"feesBps" in p && (
          <div className="col-span-2">
            <span className="text-muted-foreground">Total Fees:</span>{" "}
            <span className="font-medium">{(p as any).feesBps} bps</span>
          </div>
        )}

        <div>
          <span className="text-muted-foreground">Liquidity:</span>{" "}
          <span className="font-medium">{p.liquidity}</span>
        </div>
        <div>
          <span className="text-muted-foreground">Distributions:</span>{" "}
          <span className="font-medium">{(p as any).distribution || "—"}</span>
        </div>

        <div>
          <span className="text-muted-foreground">Lockup:</span>{" "}
          <span className="font-medium">
            {(p as any).lockupMonths ? `${(p as any).lockupMonths} months` : "None"}
          </span>
        </div>
        <div>
          <span className="text-muted-foreground">Term:</span>{" "}
          <span className="font-medium">{p.termYears}y</span>
        </div>

        <div>
          <span className="text-muted-foreground">Min Investment:</span>{" "}
          <span className="font-medium">${p.minInvestment?.toLocaleString() ?? "—"}</span>
        </div>
        <div>
          <span className="text-muted-foreground">Accredited:</span>{" "}
          <span className="font-medium">{p.accredited ? "Required" : "Not required"}</span>
        </div>

        {"volatility" in p && (
          <div>
            <span className="text-muted-foreground">Volatility:</span>{" "}
            <span className="font-medium">{(p as any).volatility}</span>
          </div>
        )}
        {"trackRecordYears" in p && (
          <div>
            <span className="text-muted-foreground">Track Record:</span>{" "}
            <span className="font-medium">{(p as any).trackRecordYears} yrs</span>
          </div>
        )}
        {"benchmark" in p && (
          <div className="col-span-2">
            <span className="text-muted-foreground">Benchmark:</span>{" "}
            <span className="font-medium">{(p as any).benchmark}</span>
          </div>
        )}
      </div>

      {Array.isArray(p.composition) && p.composition.length > 0 && (
        <div>
          <div className="text-muted-foreground mb-1">Composition</div>
          <ul className="list-disc ml-5">
            {p.composition.map((c: string, i: number) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
        </div>
      )}

      {"riskRationale" in p && (
        <div>
          <div className="text-muted-foreground mb-1">Risk Rationale</div>
          <p>{(p as any).riskRationale}</p>
        </div>
      )}
    </div>
  )
}
