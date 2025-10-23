"use client"

import { useState, useEffect, useMemo } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"

import SimulatorInvalid from "@/components/SimulatorInvalid"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Area,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceArea,
} from "recharts"

import { Alert, AlertDescription } from "@/components/ui/alert"

import investmentsData from "@/data/investments.json"
import creditBands from "@/data/credit-bands.json"
import { simulateAdvanced } from "@/lib/simulation"

// TYPES
type BandKey = "excellent" | "good" | "fair" | "poor"
type Investment = (typeof investmentsData)["investments"][number]

function aprFromBand(band: BandKey | null | undefined): number | null {
  if (!band) return null
  const rec = (creditBands as any)[band]
  return rec ? Number(rec.baseAPR) : null
}

export default function SimulatePage() {
  const searchParams = useSearchParams()

  // From /products, /allocation, or direct URL
  const productIdFromUrl = searchParams.get("product") ?? ""
  const aprFromUrl = searchParams.get("apr")
  const termFromUrl = searchParams.get("term")
  const bandFromUrl = (searchParams.get("band") as BandKey | null) ?? null

  // Optional overrides from /allocation (weighted blend)
  const customNetFromUrl = searchParams.get("net") // e.g. "9.4"
  const allocLabelFromUrl = searchParams.get("alloc") // human-readable allocation label

  const products = (investmentsData as any).investments as Investment[]
  const defaultProductId = products[0]?.id ?? ""

  // ---------- STATE ----------
  const [selectedProductId, setSelectedProductId] = useState<string>(productIdFromUrl || defaultProductId)
  const [loanAmount, setLoanAmount] = useState<number>(120000)

  // Band → APR (user can override APR)
  const [band, setBand] = useState<BandKey>(bandFromUrl ?? "good")
  const [loanAPR, setLoanAPR] = useState<number>(
    aprFromUrl ? Number(aprFromUrl) : (aprFromBand(bandFromUrl ?? "good") ?? 8.5),
  )

  // USER HORIZON (years)
  const [termYears, setTermYears] = useState<number>(termFromUrl ? Number(termFromUrl) : 3)

  // HELOC structure
  const [drawYears, setDrawYears] = useState<number>(2)
  const [repayYears, setRepayYears] = useState<number>(1)
  const [varAprEnabled, setVarAprEnabled] = useState<boolean>(false)
  const [aprBumpPerYear, setAprBumpPerYear] = useState<number>(0.5) // % per year
  const [amortizeDuringRepay, setAmortizeDuringRepay] = useState<boolean>(false)

  // Leftover allocation (after loan payment): reinvest vs payout
  const [reinvestSplitPct, setReinvestSplitPct] = useState<number>(100) // 0..100

  // Simulation outputs
  type ChartRow = {
    month: number
    payment: number // total payment (interest + principal)
    yield: number // monthly investment yield
    balance: number // portfolio balance
    interest?: number // interest component
    principal?: number // principal component
    payout?: number // income paid out to user
    reinvest?: number // reinvested leftover
    apr?: number // APR% that month (variable)
  }

  const [chartData, setChartData] = useState<ChartRow[]>([])
  const [viable, setViable] = useState<boolean>(true)
  const [reason, setReason] = useState<string | undefined>(undefined)

  const [monthlyPayment, setMonthlyPayment] = useState<number>(0) // month 1 total payment
  const [monthlyYield, setMonthlyYield] = useState<number>(0) // month 1 yield
  const [monthlyIncome, setMonthlyIncome] = useState<number>(0) // month 1 payoutToUser (net income)
  const [portfolioAtTerm, setPortfolioAtTerm] = useState<number>(0) // before payoff
  const [finalAfterPayoff, setFinalAfterPayoff] = useState<number>(0) // after payoff
  const [simDrawMonths, setSimDrawMonths] = useState<number | null>(null)

  const selectedProduct = useMemo(() => products.find((p) => p.id === selectedProductId), [products, selectedProductId])

  // Prefer blended APY from /allocation if present
  const effectiveNetReturn = useMemo(() => {
    const n = customNetFromUrl ? Number(customNetFromUrl) : Number.NaN
    if (!Number.isNaN(n)) return n
    return selectedProduct ? Number(selectedProduct.netReturn) : 0
  }, [selectedProduct, customNetFromUrl])

  const spreadVsAPR = effectiveNetReturn - loanAPR

  // Sync once from URL
  useEffect(() => {
    if (productIdFromUrl && products.some((p) => p.id === productIdFromUrl)) {
      setSelectedProductId(productIdFromUrl)
    }
    if (bandFromUrl) {
      setBand(bandFromUrl)
      const autoApr = aprFromBand(bandFromUrl)
      if (autoApr != null && !aprFromUrl) setLoanAPR(autoApr)
    }
    if (aprFromUrl && !Number.isNaN(Number(aprFromUrl))) setLoanAPR(Number(aprFromUrl))
    if (termFromUrl && !Number.isNaN(Number(termFromUrl))) setTermYears(Number(termFromUrl))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productIdFromUrl, aprFromUrl, termFromUrl, bandFromUrl])

  // Auto-update APR when band changes (user can still override)
  useEffect(() => {
    const autoApr = aprFromBand(band)
    if (autoApr != null) setLoanAPR(autoApr)
  }, [band])

  const runSimulation = () => {
    // Reset
    setChartData([])
    setViable(true)
    setReason(undefined)

    if (!selectedProduct && Number.isNaN(Number(customNetFromUrl))) {
      setViable(false)
      setReason("Please select an investment product or use an allocation.")
      return
    }
    if (!(loanAmount > 0)) {
      setViable(false)
      setReason("Loan amount must be greater than 0.")
      return
    }
    if (!(loanAPR > 0)) {
      setViable(false)
      setReason("Loan APR must be greater than 0.")
      return
    }
    if (!(termYears > 0)) {
      setViable(false)
      setReason("Investment horizon must be at least 1 year.")
      return
    }

    const horizonMonths = Math.round(termYears * 12)
    const drawMonths = Math.round(drawYears * 12)
    const repayMonths = Math.round(repayYears * 12)

    const res = simulateAdvanced(
      {
        drawMonths,
        repayMonths,
        aprAnnualStart: loanAPR,
        aprAnnualChangePerYear: varAprEnabled ? aprBumpPerYear : 0,
        amortizeDuringRepay,
      },
      {
        netApyAnnual: effectiveNetReturn, // <— product APY or allocation APY
        productTermMonths: Math.round((selectedProduct?.termYears ?? termYears) * 12),
        rolloverDragBps: 10, // optional realism
      },
      {
        loanAmount,
        horizonMonths,
        reinvestSplit: Math.min(1, Math.max(0, reinvestSplitPct / 100)),
        noOutOfPocket: true,
      },
    )

    if (!res.viable) {
      setViable(false)
      setReason(res.reason ?? "Scenario not viable.")
      return
    }

    // Persist draw shading if provided (fall back to user input)
    setSimDrawMonths((res as any).drawMonths ?? drawMonths)

    // Build chart rows with graceful fallbacks
    const rows: ChartRow[] = res.points.map((pt: any) => {
      const totalPayment = Math.round(pt.totalPayment)
      const interest = Math.round(pt.interest ?? totalPayment) // fallback: all payment is interest
      const principal = Math.round(pt.principal ?? Math.max(0, totalPayment - interest))
      const payout = Math.round(pt.payoutToUser ?? 0)
      const reinvest = Math.round(pt.reinvest ?? Math.max(0, (pt.monthlyYield ?? 0) - payout))

      return {
        month: pt.month,
        payment: totalPayment,
        yield: Math.round(pt.monthlyYield),
        balance: Math.round(pt.portfolio),
        interest,
        principal,
        payout,
        reinvest,
        apr: Number.isFinite(pt.apr) ? Number(pt.apr) : undefined,
      }
    })

    setChartData(rows)

    // Month 1 snapshots for header KPIs
    const m1 = res.points[0]
    setMonthlyPayment(m1 ? Math.round(m1.totalPayment) : 0)
    setMonthlyYield(m1 ? Math.round(m1.monthlyYield) : 0)
    setMonthlyIncome(m1 ? Math.round(m1.payoutToUser ?? 0) : 0)

    setPortfolioAtTerm(res.portfolioAtTerm)
    setFinalAfterPayoff(res.finalPortfolioAfterPayoff)
  }

  // Formatters + custom tooltip
  const money = (n: number) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 0,
    }).format(n)

  const fmtPct1 = (n: number) =>
    `${new Intl.NumberFormat("en-US", {
      maximumFractionDigits: 1,
      minimumFractionDigits: 1,
    }).format(n)}%`

  function ChartTooltip({ active, payload, label }: any) {
    if (!active || !payload || payload.length === 0) return null
    const row = payload.reduce((acc: any, p: any) => {
      acc[p.dataKey] = p.value
      return acc
    }, {})
    return (
      <div className="rounded-lg border bg-white/90 shadow-md p-3 text-sm">
        <div className="font-semibold mb-1">Month {label}</div>
        {"yield" in row && (
          <div className="flex justify-between">
            <span>Monthly Yield</span>
            <span className="font-medium">{money(row.yield)}</span>
          </div>
        )}
        {"payout" in row && row.payout > 0 && (
          <div className="flex justify-between">
            <span>Paid-out Income</span>
            <span className="font-medium">{money(row.payout)}</span>
          </div>
        )}
        {"reinvest" in row && row.reinvest > 0 && (
          <div className="flex justify-between">
            <span>Reinvested</span>
            <span className="font-medium">{money(row.reinvest)}</span>
          </div>
        )}
        {"interest" in row && (
          <div className="flex justify-between">
            <span>Interest</span>
            <span className="font-medium">{money(row.interest)}</span>
          </div>
        )}
        {"principal" in row && row.principal > 0 && (
          <div className="flex justify-between">
            <span>Principal</span>
            <span className="font-medium">{money(row.principal)}</span>
          </div>
        )}
        <div className="border-t my-2" />
        {"balance" in row && (
          <div className="flex justify-between">
            <span>Portfolio Balance</span>
            <span className="font-semibold">{money(row.balance)}</span>
          </div>
        )}
        {"apr" in row && Number.isFinite(row.apr) && (
          <div className="flex justify-between">
            <span>APR</span>
            <span className="font-medium">{fmtPct1(row.apr)}</span>
          </div>
        )}
      </div>
    )
  }

  // Derived labels
  const monthsLabel = `${Math.max(1, Math.round(termYears * 12))}-Month Projection`
  const allocationNote = customNetFromUrl
    ? allocLabelFromUrl
      ? `Using allocation: ${allocLabelFromUrl}`
      : "Using allocation (weighted APY)"
    : selectedProduct
      ? `Using product: ${selectedProduct.name}`
      : ""

  // Simple “YTD net” mock: sum first 12 months (paid-out income − total payments)
  const ytdNet = useMemo(() => {
    const first12 = chartData.slice(0, 12)
    return first12.reduce((sum, r) => {
      const payout = r.payout ?? 0
      const outOfPocket = Math.max(0, (r.payment ?? 0) - (r.yield ?? 0))
      return sum + payout - outOfPocket
    }, 0)
  }, [chartData])

  // Progress bar: draw vs repay
  const totalMonths = Math.max(1, Math.round(termYears * 12))
  const drawMonths = simDrawMonths ?? Math.round(drawYears * 12)
  const drawPct = Math.min(100, Math.max(0, Math.round((drawMonths / totalMonths) * 100)))

  return (
    <div className="container mx-auto px-4 py-12">
      <div className="max-w-7xl mx-auto space-y-8">
        <div className="text-center space-y-5">
          <h1 className="text-4xl md:text-5xl font-bold text-balance tracking-tight bg-gradient-to-br from-foreground to-foreground/70 bg-clip-text">
            Investment Simulator
          </h1>
          <p className="text-lg text-muted-foreground text-balance max-w-3xl mx-auto leading-relaxed">
            Model a HELOC with draw/repayment, variable APR, and flexible income vs. reinvest split.
          </p>
          {allocationNote && (
            <div className="inline-flex items-center gap-2 text-sm font-medium text-primary bg-primary/10 border border-primary/20 rounded-full px-5 py-2.5 shadow-sm">
              <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
              {allocationNote}
            </div>
          )}
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-1 border-2 shadow-xl shadow-black/5 hover:shadow-2xl hover:shadow-black/10 transition-shadow duration-300">
            <CardHeader className="pb-5 border-b bg-gradient-to-br from-primary/5 to-transparent">
              <CardTitle className="text-xl font-bold">Simulation Parameters</CardTitle>
              <CardDescription className="text-base leading-relaxed">
                Configure your borrowing and strategy
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6 pt-6">
              {/* Product */}
              <div className="space-y-2.5">
                <Label htmlFor="product" className="text-sm font-semibold text-foreground">
                  Investment Product
                </Label>
                <Select value={selectedProductId} onValueChange={setSelectedProductId}>
                  <SelectTrigger id="product" className="h-12 border-2 hover:border-primary/50 transition-colors">
                    <SelectValue placeholder="Select a product" />
                  </SelectTrigger>
                  <SelectContent>
                    {products.map((inv) => (
                      <SelectItem key={inv.id} value={inv.id}>
                        {inv.name} ({inv.netReturn}%)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {customNetFromUrl && (
                  <div className="text-xs font-medium text-primary bg-primary/10 border border-primary/20 rounded-lg px-3 py-2 flex items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary" />
                    Overridden by allocation APY:{" "}
                    <span className="font-bold">{Number(customNetFromUrl).toFixed(1)}%</span>
                  </div>
                )}
              </div>

              {/* Loan amount */}
              <div className="space-y-2.5">
                <Label htmlFor="loanAmount" className="text-sm font-semibold text-foreground">
                  Loan Amount
                </Label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold text-base">
                    $
                  </span>
                  <Input
                    id="loanAmount"
                    type="number"
                    value={loanAmount}
                    onChange={(e) => setLoanAmount(Number(e.target.value))}
                    className="pl-9 h-12 border-2 hover:border-primary/50 focus:border-primary transition-colors text-base font-medium"
                  />
                </div>
              </div>

              {/* Band → APR */}
              <div className="space-y-2.5">
                <Label className="text-sm font-semibold text-foreground">Credit Band (auto-sets APR)</Label>
                <Select value={band} onValueChange={(v) => setBand(v as BandKey)}>
                  <SelectTrigger className="h-12 border-2 hover:border-primary/50 transition-colors">
                    <SelectValue placeholder="Select credit band" />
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

              {/* APR override */}
              <div className="space-y-2.5">
                <Label htmlFor="loanAPR" className="text-sm font-semibold text-foreground">
                  Loan APR (%)
                </Label>
                <Input
                  id="loanAPR"
                  type="number"
                  step="0.1"
                  value={loanAPR}
                  onChange={(e) => setLoanAPR(Number(e.target.value))}
                  className="h-12 border-2 hover:border-primary/50 focus:border-primary transition-colors text-base font-medium"
                />
                <p className="text-xs text-muted-foreground leading-relaxed">
                  You can override APR manually after choosing a band.
                </p>
              </div>

              {/* Horizon */}
              <div className="space-y-2.5">
                <Label htmlFor="termYears" className="text-sm font-semibold text-foreground">
                  Investment Horizon (years)
                </Label>
                <Input
                  id="termYears"
                  type="number"
                  min={1}
                  value={termYears}
                  onChange={(e) => setTermYears(Number(e.target.value))}
                  className="h-12 border-2 hover:border-primary/50 focus:border-primary transition-colors text-base font-medium"
                />
              </div>

              <div className="space-y-4 pt-4 border-t-2 border-primary/10">
                <p className="text-sm font-bold text-foreground flex items-center gap-2">
                  <div className="w-1 h-4 bg-primary rounded-full" />
                  HELOC Structure
                </p>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="drawYears" className="text-xs font-semibold text-foreground">
                      Draw Period (years)
                    </Label>
                    <Input
                      id="drawYears"
                      type="number"
                      min={0}
                      value={drawYears}
                      onChange={(e) => setDrawYears(Number(e.target.value))}
                      className="h-11 border-2 hover:border-primary/50 focus:border-primary transition-colors font-medium"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="repayYears" className="text-xs font-semibold text-foreground">
                      Repayment Period (years)
                    </Label>
                    <Input
                      id="repayYears"
                      type="number"
                      min={0}
                      value={repayYears}
                      onChange={(e) => setRepayYears(Number(e.target.value))}
                      className="h-11 border-2 hover:border-primary/50 focus:border-primary transition-colors font-medium"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="aprBump" className="text-xs font-semibold text-foreground">
                      Variable APR (+%/yr)
                    </Label>
                    <Input
                      id="aprBump"
                      type="number"
                      step="0.1"
                      value={varAprEnabled ? aprBumpPerYear : 0}
                      onChange={(e) => setAprBumpPerYear(Number(e.target.value))}
                      disabled={!varAprEnabled}
                      className="h-11 border-2 hover:border-primary/50 focus:border-primary transition-colors font-medium disabled:opacity-50"
                    />
                    <div className="mt-2">
                      <label className="inline-flex items-center gap-2.5 cursor-pointer group">
                        <input
                          type="checkbox"
                          checked={varAprEnabled}
                          onChange={(e) => setVarAprEnabled(e.target.checked)}
                          className="w-4 h-4 rounded border-2 border-primary/30 text-primary focus:ring-2 focus:ring-primary/20 cursor-pointer"
                        />
                        <span className="text-xs font-medium group-hover:text-primary transition-colors">
                          Enable variable rate
                        </span>
                      </label>
                    </div>
                  </div>

                  <div className="flex flex-col justify-end space-y-2">
                    <label className="inline-flex items-center gap-2.5 cursor-pointer group">
                      <input
                        type="checkbox"
                        checked={amortizeDuringRepay}
                        onChange={(e) => setAmortizeDuringRepay(e.target.checked)}
                        className="w-4 h-4 rounded border-2 border-primary/30 text-primary focus:ring-2 focus:ring-primary/20 cursor-pointer"
                      />
                      <span className="text-xs font-medium group-hover:text-primary transition-colors">
                        Amortize principal in repayment
                      </span>
                    </label>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Off = interest-only throughout. On = linear principal paydown during repayment.
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t">
  <p className="text-sm font-semibold">Yield Allocation: Reinvest vs Monthly Income</p>
  <Label htmlFor="split">Reinvest split: {reinvestSplitPct}%</Label>
  <input
    id="split"
    type="range"
    min={0}
    max={100}
    step={5}
    value={reinvestSplitPct}
    onChange={(e) => setReinvestSplitPct(Number(e.target.value))}
    className="range w-full"
    style={{ "--progress": `${reinvestSplitPct}%` } as React.CSSProperties}
  />
  <p className="text-xs text-muted-foreground">
    {reinvestSplitPct}% reinvested to grow the portfolio; {100 - reinvestSplitPct}% paid out as monthly income.
  </p>
</div>

              <Button
                onClick={runSimulation}
                className="w-full h-13 text-base font-bold shadow-lg shadow-primary/30 hover:shadow-xl hover:shadow-primary/40 transition-all duration-300 hover:scale-[1.02]"
                size="lg"
              >
                Run Simulation
              </Button>

              <div className="pt-5 border-t-2 space-y-4 rounded-xl bg-gradient-to-br from-primary/5 to-primary/10 border-2 border-primary/20 p-5 shadow-inner">
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-muted-foreground text-sm">Effective Net APY:</span>
                  <span className="font-bold text-2xl text-primary">{effectiveNetReturn}%</span>
                </div>
                <div className="h-px bg-primary/20" />
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-muted-foreground text-sm">Spread vs APR:</span>
                  <span
                    className={`font-bold text-2xl ${
                      spreadVsAPR >= 5 ? "text-green-600" : spreadVsAPR >= 3 ? "text-amber-600" : "text-red-600"
                    }`}
                  >
                    {spreadVsAPR.toFixed(1)}%
                  </span>
                </div>
              </div>

              {!viable && reason && (
                <Alert variant="destructive" className="mt-4 border-2 shadow-lg">
                  <AlertDescription className="font-medium leading-relaxed">{reason}</AlertDescription>
                </Alert>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-2 border-2 shadow-xl shadow-black/5 hover:shadow-2xl hover:shadow-black/10 transition-shadow duration-300">
            <CardHeader className="pb-5 border-b bg-gradient-to-br from-primary/5 to-transparent">
              <CardTitle className="text-xl font-bold">{monthsLabel}</CardTitle>
              <CardDescription className="text-base leading-relaxed">
                Bars = Interest/Principal • Areas = Yield & Paid-out Income • Line = Portfolio (and APR if enabled)
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-6">
              {/* Invalid banner */}
              {!viable && (
                <div className="mb-4">
                  <SimulatorInvalid
                    message={
                      reason ??
                      "At these inputs, monthly investment yield does not cover loan payments. Reduce amount or choose a higher-yield product."
                    }
                  />
                </div>
              )}

              {viable && chartData.length > 0 ? (
                <div className="space-y-6">
                  <ResponsiveContainer width="100%" height={360}>
                    <ComposedChart data={chartData} margin={{ top: 10, right: 20, left: 8, bottom: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis
                        dataKey="month"
                        label={{ value: "Month", position: "insideBottom", offset: -8 }}
                        tickMargin={8}
                      />
                      {/* Left axis: USD */}
                      <YAxis
                        yAxisId="left"
                        tickFormatter={(v) => (Math.abs(v) >= 1000 ? `$${Math.round(v / 1000)}k` : `$${v}`)}
                        label={{ value: "USD", angle: -90, position: "insideLeft" }}
                        width={60}
                      />
                      {/* Right axis: APR% if present */}
                      <YAxis
                        yAxisId="right"
                        orientation="right"
                        domain={[0, (dataMax: number) => Math.max((dataMax || 0) * 1.15, 10)]}
                        tickFormatter={(v) => `${v}%`}
                        hide={!chartData.some((d) => Number.isFinite(d.apr as number))}
                        width={40}
                      />

                      <Tooltip content={<ChartTooltip />} />
                      <Legend />

                      {/* subtle phase shading */}
                      {Number.isFinite(simDrawMonths as any) && simDrawMonths && simDrawMonths > 0 && (
                        <>
                          <ReferenceArea
                            x1={1}
                            x2={simDrawMonths}
                            yAxisId="left"
                            strokeOpacity={0}
                            fill="currentColor"
                            fillOpacity={0.06}
                            label={{
                              value: "Draw (IO)",
                              position: "insideTopLeft",
                              offset: 10,
                            }}
                          />
                          <ReferenceArea
                            x1={(simDrawMonths as number) + 0.01}
                            x2={chartData.length}
                            yAxisId="left"
                            strokeOpacity={0}
                            fill="currentColor"
                            fillOpacity={0.03}
                            label={{
                              value: "Repayment",
                              position: "insideTopLeft",
                              offset: 10,
                            }}
                          />
                        </>
                      )}

                      {/* Stacked bars: Interest + Principal */}
                      <Bar
                        yAxisId="left"
                        dataKey="interest"
                        name="Interest"
                        stackId="pay"
                        fill="currentColor"
                        opacity={0.7}
                      />
                      <Bar
                        yAxisId="left"
                        dataKey="principal"
                        name="Principal"
                        stackId="pay"
                        fill="currentColor"
                        opacity={0.35}
                        hide={!chartData.some((d) => (d.principal ?? 0) > 0)}
                      />

                      {/* Areas: Yield and Paid-out Income */}
                      <defs>
                        <linearGradient id="gYield" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="currentColor" stopOpacity={0.25} />
                          <stop offset="100%" stopColor="currentColor" stopOpacity={0.05} />
                        </linearGradient>
                        <linearGradient id="gPayout" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="currentColor" stopOpacity={0.2} />
                          <stop offset="100%" stopColor="currentColor" stopOpacity={0.03} />
                        </linearGradient>
                      </defs>

                      <Area
                        yAxisId="left"
                        type="monotone"
                        dataKey="yield"
                        name="Monthly Yield"
                        stroke="currentColor"
                        fill="url(#gYield)"
                        strokeWidth={2}
                        dot={false}
                        isAnimationActive={false}
                      />
                      <Area
                        yAxisId="left"
                        type="monotone"
                        dataKey="payout"
                        name="Paid-out Income"
                        stroke="currentColor"
                        fill="url(#gPayout)"
                        strokeDasharray="4 3"
                        strokeWidth={1.5}
                        dot={false}
                        hide={!chartData.some((d) => (d.payout ?? 0) > 0)}
                        isAnimationActive={false}
                      />

                      {/* Lines: Portfolio (left), APR (right) */}
                      <Line
                        yAxisId="left"
                        type="monotone"
                        dataKey="balance"
                        name="Portfolio Balance"
                        strokeWidth={2.25}
                        dot={false}
                        isAnimationActive={false}
                      />
                      <Line
                        yAxisId="right"
                        type="monotone"
                        dataKey="apr"
                        name="APR"
                        strokeWidth={1.75}
                        strokeDasharray="3 3"
                        dot={false}
                        hide={!chartData.some((d) => Number.isFinite(d.apr as number))}
                        isAnimationActive={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>

                  <div className="grid grid-cols-2 md:grid-cols-6 gap-4 pt-6 border-t-2">
                    <div className="space-y-1.5">
                      <p className="text-xs font-medium text-muted-foreground">Monthly Payment (start)</p>
                      <p className="text-xl font-bold text-foreground">{money(monthlyPayment)}</p>
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-xs font-medium text-muted-foreground">Monthly Yield (start)</p>
                      <p className="text-xl font-bold text-primary">{money(monthlyYield)}</p>
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-xs font-medium text-muted-foreground">Monthly Income Paid Out</p>
                      <p className="text-xl font-bold text-foreground">{money(monthlyIncome)}</p>
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-xs font-medium text-muted-foreground">Portfolio at Term</p>
                      <p className="text-xl font-bold text-foreground">{money(portfolioAtTerm)}</p>
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-xs font-medium text-muted-foreground">Final Portfolio (after payoff)</p>
                      <p className="text-xl font-bold text-foreground">{money(finalAfterPayoff)}</p>
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-xs font-medium text-muted-foreground">Spread vs APR</p>
                      <p
                        className={`text-xl font-bold ${
                          spreadVsAPR >= 5 ? "text-green-600" : spreadVsAPR >= 3 ? "text-amber-600" : "text-red-600"
                        }`}
                      >
                        {spreadVsAPR.toFixed(1)}%
                      </p>
                    </div>
                  </div>

                  <Card className="border-2 border-green-200/60 bg-gradient-to-br from-green-50/50 to-transparent shadow-md">
                    <CardHeader className="pb-4">
                      <CardTitle className="text-lg font-bold flex items-center gap-2">
                        <div className="w-1.5 h-5 bg-green-600 rounded-full" />
                        Monthly Payout Receipt
                      </CardTitle>
                      <CardDescription className="leading-relaxed">
                        Month 1 breakdown (educational mock)
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="grid md:grid-cols-2 gap-4">
                      <ReceiptCol
                        title="Investment Yield"
                        rows={[
                          ["Gross Yield this Month", money(monthlyYield)],
                          ["Paid Out to You", money(monthlyIncome)],
                          ["Reinvested", money(Math.max(0, monthlyYield - monthlyIncome))],
                        ]}
                      />
                      <ReceiptCol
                        title="Loan Payment"
                        rows={[
                          ["Total Payment", money(monthlyPayment)],
                          ["Interest Portion", money(chartData[0]?.interest ?? monthlyPayment)],
                          ["Principal Portion", money(chartData[0]?.principal ?? 0)],
                        ]}
                      />
                    </CardContent>
                  </Card>

                  <Card className="border-2 shadow-md">
                    <CardHeader className="pb-4 bg-gradient-to-br from-primary/5 to-transparent">
                      <CardTitle className="text-lg font-bold flex items-center gap-2">
                        <div className="w-1.5 h-5 bg-primary rounded-full" />
                        My Dashboard (Preview)
                      </CardTitle>
                      <CardDescription className="leading-relaxed">How this would look after you fund</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-5 pt-5">
                      <div className="grid md:grid-cols-5 gap-4">
                        <Kpi label="Next Payment Due" value={money(monthlyPayment)} />
                        <Kpi label="Monthly Income Credited" value={money(monthlyIncome)} />
                        <Kpi label="YTD Net (to you)" value={money(ytdNet)} tone={ytdNet >= 0 ? "green" : "red"} />
                        <Kpi label="Portfolio Value" value={money(chartData[chartData.length - 1]?.balance ?? 0)} />
                        <Kpi label="Projected Final (after payoff)" value={money(finalAfterPayoff)} accent />
                      </div>

                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-muted-foreground">Draw → Repayment</p>
                        <div className="w-full h-3 rounded-full bg-muted overflow-hidden border-2 border-border/50 shadow-inner">
                          <div
                            className="h-full bg-gradient-to-r from-primary to-primary/80 transition-all duration-500"
                            style={{ width: `${drawPct}%` }}
                          />
                        </div>
                        <div className="flex justify-between text-xs font-medium">
                          <span className="text-primary">Draw ({drawPct}%)</span>
                          <span className="text-muted-foreground">Repayment ({100 - drawPct}%)</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-3">
                        <a href="mailto:hello@tappable.ai?subject=I'd%20like%20to%20discuss%20my%20plan">
                          <Button className="shadow-md hover:shadow-lg transition-all">Talk to an Advisor</Button>
                        </a>
                        <a
                          href={`mailto:hello@tappable.ai?subject=Email%20me%20this%20plan&body=${encodeURIComponent(
                            `Loan: ${money(loanAmount)} @ ${loanAPR.toFixed(2)}% APR
Effective Net APY: ${effectiveNetReturn}%
Reinvest split: ${reinvestSplitPct}%
Next Payment: ${money(monthlyPayment)}
Monthly Income: ${money(monthlyIncome)}
Projected Final (after payoff): ${money(finalAfterPayoff)}`,
                          )}`}
                        >
                          <Button
                            variant="outline"
                            className="border-2 hover:border-primary/50 shadow-sm bg-transparent"
                          >
                            Email me this plan
                          </Button>
                        </a>
                        <Link href="/prequal">
                          <Button variant="ghost" className="hover:bg-primary/10">
                            Pre-Qual (Mock)
                          </Button>
                        </Link>
                      </div>
                    </CardContent>
                  </Card>

                  <Card className="border-2 border-amber-200/60 bg-gradient-to-br from-amber-50/50 to-transparent shadow-md">
                    <CardHeader className="pb-4">
                      <CardTitle className="text-lg font-bold flex items-center gap-2">
                        <div className="w-1.5 h-5 bg-amber-600 rounded-full" />
                        Final Payoff & Lien Release
                      </CardTitle>
                      <CardDescription className="leading-relaxed">
                        At end of horizon, the loan is paid off and the lien is removed. You keep the remainder.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="grid md:grid-cols-3 gap-4">
                      <ReceiptCol title="At Term" rows={[["Portfolio at Term", money(portfolioAtTerm)]]} />
                      <ReceiptCol title="Payoff" rows={[["Loan Payoff", money(Math.max(loanAmount, 0))]]} />
                      <ReceiptCol title="Net to You" rows={[["After Payoff (kept)", money(finalAfterPayoff)]]} />
                    </CardContent>
                  </Card>
                </div>
              ) : (
                <div className="h-[360px] flex items-center justify-center text-muted-foreground text-base font-medium">
                  Configure parameters and run simulation to see results
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <p className="text-xs text-muted-foreground text-center leading-relaxed">
          * Educational demo; returns not guaranteed. "No out-of-pocket" rule enforced monthly.
        </p>
      </div>
    </div>
  )
}

/* ---------- Small helpers ---------- */

function Kpi({
  label,
  value,
  accent,
  tone,
}: {
  label: string
  value: string
  accent?: boolean
  tone?: "green" | "amber" | "red"
}) {
  const color =
    tone === "green" ? "text-green-600" : tone === "amber" ? "text-amber-600" : tone === "red" ? "text-red-600" : ""
  return (
    <div className="space-y-1.5 p-3 rounded-lg bg-muted/30 border border-border/50 hover:border-primary/30 transition-colors">
      <p className="text-xs font-medium text-muted-foreground leading-relaxed">{label}</p>
      <p className={`text-xl font-bold ${accent ? "text-primary" : "text-foreground"} ${color}`}>{value}</p>
    </div>
  )
}

function ReceiptCol({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <div className="rounded-lg border-2 border-border/50 p-4 bg-gradient-to-br from-muted/30 to-transparent hover:border-primary/30 transition-colors">
      <div className="text-sm font-bold mb-3 text-foreground flex items-center gap-2">
        <div className="w-1 h-4 bg-primary rounded-full" />
        {title}
      </div>
      <div className="space-y-2 text-sm">
        {rows.map(([k, v], i) => (
          <div key={i} className="flex justify-between items-center">
            <span className="text-muted-foreground font-medium">{k}</span>
            <span className="font-bold text-foreground">{v}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
