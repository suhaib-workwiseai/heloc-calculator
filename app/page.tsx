"use client"

import { useMemo, useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import Link from "next/link"
import dynamic from "next/dynamic"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Alert, AlertDescription } from "@/components/ui/alert"

import { equityFormSchema, type EquityFormData } from "@/lib/schemas"
import creditBands from "@/data/credit-bands.json"
import { calcTappableEquity, calcCltv, estimateAPRFromBand, type BandKey } from "@/lib/equity"
import { fetchRentcastValueEstimate } from "@/lib/rentcast"

// Leaflet runs in the browser → disable SSR
const MapPreviewLeaflet = dynamic(() => import("@/components/MapPreviewLeaflet"), { ssr: false })

const MAX_CLTV_FRACTION = 0.8
const MAX_CLTV_PERCENT = MAX_CLTV_FRACTION * 100
type RiskTolerance = "Low" | "Moderate" | "High"

export default function HomePage() {
  const [isAccredited, setIsAccredited] = useState(false)
  const [userRiskTolerance, setUserRiskTolerance] = useState<RiskTolerance>("Moderate")

  // AVM UI state
  const [avmLoading, setAvmLoading] = useState(false)
  const [avmError, setAvmError] = useState<string | null>(null)
  const [avmMeta, setAvmMeta] = useState<{ source: string; confidence: string } | null>(null)

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm<EquityFormData>({
    resolver: zodResolver(equityFormSchema),
    defaultValues: {
      useEstimate: false,
      creditBand: "good",
      termYears: 5,
    },
  })

  const useEstimate = watch("useEstimate")
  const address = watch("address")
  const homeValue = watch("homeValue")
  const mortgageBalance = watch("mortgageBalance")
  const desiredDraw = watch("desiredDraw")
  const creditBand = watch("creditBand") as BandKey
  const termYears = watch("termYears")

  const derived = useMemo(() => {
    const hv = Number(homeValue) || 0
    const mb = Number(mortgageBalance) || 0
    const draw = Number(desiredDraw) || 0

    const { cap, ltv } = calcTappableEquity(hv, mb, MAX_CLTV_FRACTION)
    const cltvAfterDrawPct = calcCltv(hv, mb, draw) * 100
    const estimatedAPR = estimateAPRFromBand(creditBand, creditBands as any)

    const drawValid = draw <= cap
    const cltvValid = cltvAfterDrawPct <= MAX_CLTV_PERCENT

    return {
      ltvPct: ltv * 100,
      cltvAfterDrawPct,
      tappableEquity: Math.round(cap),
      estimatedAPR,
      maxDraw: Math.round(cap),
      drawValid,
      cltvValid,
    }
  }, [homeValue, mortgageBalance, desiredDraw, creditBand])

  const onSubmit = (data: EquityFormData) => {
    const hv = data.homeValue
    const mb = data.mortgageBalance
    const draw = data.desiredDraw

    const { cap } = calcTappableEquity(hv, mb, MAX_CLTV_FRACTION)
    const cltvAfterDrawPct = calcCltv(hv, mb, draw) * 100

    if (draw > cap) {
      setError("desiredDraw", { type: "manual", message: "Requested draw exceeds tappable equity cap (80% CLTV)." })
      return
    }
    if (cltvAfterDrawPct > MAX_CLTV_PERCENT) {
      setError("desiredDraw", { type: "manual", message: "Combined LTV exceeds 80% after requested draw." })
      return
    }
    clearErrors("desiredDraw")
    document.getElementById("results")?.focus()
  }

  // AVM handler (RentCast)
  const onFetchEstimate = async () => {
    setAvmError(null)
    setAvmMeta(null)

    const addr = (address || "").trim()
    if (!addr) {
      setAvmError("Please enter a property address first.")
      return
    }

    try {
      setAvmLoading(true)
      const est = await fetchRentcastValueEstimate(addr)
      setValue("homeValue", est.price, { shouldValidate: true, shouldDirty: true })
      setValue("useEstimate", true, { shouldDirty: true })
      setAvmMeta({
        source: "RentCast",
        confidence: est.priceRangeLow && est.priceRangeHigh ? "Range provided" : "—",
      })
    } catch (e: any) {
      setAvmError(e?.message || "Couldn’t fetch estimate; you can enter a value manually.")
      setValue("useEstimate", false, { shouldDirty: true })
    } finally {
      setAvmLoading(false)
    }
  }

  const money0 = (n: number) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n)

  const hasInputs = Number(homeValue) > 0 && Number(mortgageBalance) >= 0 && Number.isFinite(derived.estimatedAPR)

  const canProceed = hasInputs && derived.drawValid && derived.cltvValid

  return (
    <div className="container mx-auto px-4 py-12">
      <div className="max-w-4xl mx-auto space-y-8">
        {/* HERO */}
        <section className="mb-10 rounded-3xl bg-gradient-to-br from-primary/5 via-background to-accent/5 border-2 border-border/50 p-10 shadow-xl shadow-black/5">
          <div className="max-w-4xl mx-auto grid md:grid-cols-2 gap-8 items-center">
            <div className="space-y-5">
              <div className="inline-flex items-center gap-2 text-primary text-sm font-semibold mb-2 px-3 py-1.5 rounded-full bg-primary/10 border border-primary/20">
                <span className="h-2 w-2 rounded-full bg-primary animate-pulse" /> Educational demo — not financial
                advice
              </div>
              <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-balance leading-tight">
                Turn <span className="text-primary">home equity</span> into smarter income — with no out-of-pocket.
              </h1>
              <p className="mt-4 text-lg text-muted-foreground leading-relaxed">
                Estimate your tappable equity, see projected payments vs. yield, and compare curated investment products
                that must beat your loan APR by at least 3–5%.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <a href="#calculator">
                  <Button size="lg" className="h-12 px-6 text-base font-semibold shadow-lg shadow-primary/25">
                    Check my equity
                  </Button>
                </a>
                <a href="/products">
                  <Button
                    variant="outline"
                    size="lg"
                    className="h-12 px-6 text-base font-semibold border-2 bg-transparent"
                  >
                    Browse products
                  </Button>
                </a>
              </div>
              <div className="mt-5 text-xs text-muted-foreground">
                No login • No data stored • Your numbers stay in this session
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-2xl border-2 border-border/50 bg-card/80 backdrop-blur-sm p-5 shadow-lg hover:shadow-xl transition-shadow">
                <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">
                  No out-of-pocket rule
                </div>
                <div className="text-2xl font-bold mb-2">Yield ≥ Interest</div>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  We block scenarios that don't cover interest payments.
                </p>
              </div>
              <div className="rounded-2xl border-2 border-border/50 bg-card/80 backdrop-blur-sm p-5 shadow-lg hover:shadow-xl transition-shadow">
                <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">
                  Transparent fees
                </div>
                <div className="text-2xl font-bold mb-2">1.75% all-in*</div>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Assumed platform + advisory baked into net returns.
                </p>
              </div>
              <div className="rounded-2xl border-2 border-border/50 bg-card/80 backdrop-blur-sm p-5 shadow-lg hover:shadow-xl transition-shadow">
                <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">
                  Minimum spread
                </div>
                <div className="text-2xl font-bold mb-2">≥ 3–5%</div>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Products are flagged if spread is too thin.
                </p>
              </div>
              <div className="rounded-2xl border-2 border-border/50 bg-card/80 backdrop-blur-sm p-5 shadow-lg hover:shadow-xl transition-shadow">
                <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">
                  Quick simulation
                </div>
                <div className="text-2xl font-bold mb-2">24-month view</div>
                <p className="text-sm text-muted-foreground leading-relaxed">Cash-flow vs. compounding side-by-side.</p>
              </div>
            </div>
          </div>
        </section>

        {/* CALCULATOR */}
        <Card id="calculator" className="border-2 border-border/50 shadow-xl shadow-black/5">
          <CardHeader className="space-y-3 pb-6">
            <CardTitle className="text-2xl font-bold">Property &amp; Loan Details</CardTitle>
            <CardDescription className="text-base">
              Enter your information to calculate available equity
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
              {/* Address + Fetch button */}
              <div className="space-y-2">
                <div className="flex items-end gap-3">
                  <div className="flex-1">
                    <Label htmlFor="address" className="text-sm font-semibold mb-2 block">
                      Property Address
                    </Label>
                    <Input
                      id="address"
                      placeholder="123 Main St, City, State ZIP"
                      {...register("address")}
                      className="h-11"
                    />
                    {errors.address && <p className="text-sm text-destructive mt-1.5">{errors.address.message}</p>}
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={onFetchEstimate}
                    disabled={avmLoading}
                    className="shrink-0 h-11 px-5 font-semibold"
                  >
                    {avmLoading ? "Fetching…" : "Fetch Estimate"}
                  </Button>
                </div>

                {/* AVM status banners */}
                {avmMeta && (
                  <div className="text-sm text-primary font-medium bg-primary/10 border border-primary/20 rounded-lg px-4 py-2.5">
                    Estimate loaded from {avmMeta.source}. Confidence:{" "}
                    <span className="font-semibold">{avmMeta.confidence}</span>. Toggle "Use estimate" off to enter a
                    manual value.
                  </div>
                )}
                {avmError && (
                  <Alert variant="destructive" className="border-2">
                    <AlertDescription className="font-medium">
                      {avmError} — using your manual value if provided.
                    </AlertDescription>
                  </Alert>
                )}

                {/* Map preview (display-only) */}
                <div className="mt-4">
                  <MapPreviewLeaflet address={address} />
                </div>
              </div>

              {/* Home value */}
              <div className="space-y-2">
                <div className="flex items-center justify-between mb-2">
                  <Label htmlFor="homeValue" className="text-sm font-semibold">
                    Estimated Home Value
                  </Label>
                  <div className="flex items-center gap-2">
                    <Label htmlFor="useEstimate" className="text-sm font-medium text-muted-foreground">
                      Use estimate
                    </Label>
                    <Switch
                      id="useEstimate"
                      checked={useEstimate}
                      onCheckedChange={(checked) => {
                        setValue("useEstimate", checked)
                        if (checked && !homeValue) setValue("homeValue", 500000)
                      }}
                    />
                  </div>
                </div>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold text-base">
                    $
                  </span>
                  <Input
                    id="homeValue"
                    type="number"
                    placeholder="500000"
                    className="pl-9 h-11 text-base"
                    readOnly={useEstimate}
                    {...register("homeValue", { valueAsNumber: true })}
                  />
                </div>
                {errors.homeValue && <p className="text-sm text-destructive mt-1.5">{errors.homeValue.message}</p>}
              </div>

              {/* Mortgage */}
              <div className="space-y-2">
                <Label htmlFor="mortgageBalance" className="text-sm font-semibold mb-2 block">
                  Current Mortgage Balance
                </Label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold text-base">
                    $
                  </span>
                  <Input
                    id="mortgageBalance"
                    type="number"
                    placeholder="300000"
                    className="pl-9 h-11 text-base"
                    {...register("mortgageBalance", { valueAsNumber: true })}
                  />
                </div>
                {errors.mortgageBalance && (
                  <p className="text-sm text-destructive mt-1.5">{errors.mortgageBalance.message}</p>
                )}
              </div>

              {/* Desired draw */}
              <div className="space-y-2">
                <Label htmlFor="desiredDraw" className="text-sm font-semibold mb-2 block">
                  Desired Draw Amount
                </Label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold text-base">
                    $
                  </span>
                  <Input
                    id="desiredDraw"
                    type="number"
                    placeholder="50000"
                    className="pl-9 h-11 text-base"
                    {...register("desiredDraw", { valueAsNumber: true })}
                  />
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setValue("desiredDraw", derived.maxDraw)}
                  className="mt-2 font-semibold"
                >
                  Use max ({money0(derived.maxDraw)})
                </Button>
                {!derived.drawValid && (
                  <Alert variant="destructive" className="mt-3 border-2" aria-live="polite">
                    <AlertDescription className="font-medium">
                      Requested draw exceeds tappable equity cap (max {money0(derived.tappableEquity)} at 80% CLTV).
                    </AlertDescription>
                  </Alert>
                )}
                {!derived.cltvValid && (
                  <Alert variant="destructive" className="mt-3 border-2" aria-live="polite">
                    <AlertDescription className="font-medium">
                      Combined LTV exceeds 80% after requested draw.
                    </AlertDescription>
                  </Alert>
                )}
                {errors.desiredDraw && <p className="text-sm text-destructive mt-1.5">{errors.desiredDraw.message}</p>}
              </div>

              {/* Band + Term */}
              <div className="grid md:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <Label htmlFor="creditBand" className="text-sm font-semibold mb-2 block">
                    Credit Score Range
                  </Label>
                  <Select
                    value={creditBand}
                    onValueChange={(value) => setValue("creditBand", value as EquityFormData["creditBand"])}
                  >
                    <SelectTrigger id="creditBand" className="h-11">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(creditBands).map(([key, value]) => (
                        <SelectItem key={key} value={key}>
                          {value.label} — est. APR {value.baseAPR}%
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="termYears" className="text-sm font-semibold mb-2 block">
                    Loan Term (Years)
                  </Label>
                  <Input
                    id="termYears"
                    type="number"
                    min="2"
                    max="30"
                    className="h-11"
                    {...register("termYears", { valueAsNumber: true })}
                  />
                  {errors.termYears && <p className="text-sm text-destructive mt-1.5">{errors.termYears.message}</p>}
                </div>
              </div>

              {/* Accreditation + Risk */}
              <div className="grid md:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <Label className="text-sm font-semibold mb-2 block">Accredited Investor?</Label>
                  <Select value={isAccredited ? "yes" : "no"} onValueChange={(v) => setIsAccredited(v === "yes")}>
                    <SelectTrigger className="h-11">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="no">No</SelectItem>
                      <SelectItem value="yes">Yes</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label className="text-sm font-semibold mb-2 block">Risk Tolerance</Label>
                  <Select value={userRiskTolerance} onValueChange={(v) => setUserRiskTolerance(v as RiskTolerance)}>
                    <SelectTrigger className="h-11">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Low">Low</SelectItem>
                      <SelectItem value="Moderate">Moderate</SelectItem>
                      <SelectItem value="High">High</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <Button
                type="submit"
                className="w-full h-12 text-base font-semibold shadow-lg shadow-primary/25"
                size="lg"
              >
                Calculate Equity
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* RESULTS */}
        {hasInputs && (
          <Card
            id="results"
            tabIndex={-1}
            className="border-2 border-primary/30 shadow-xl shadow-primary/10 bg-gradient-to-br from-card to-primary/5 focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <CardHeader className="space-y-3 pb-6">
              <CardTitle className="text-2xl font-bold">Your Equity Analysis</CardTitle>
              <CardDescription className="text-base">
                * Educational demo — estimates only; not financial advice.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid md:grid-cols-2 gap-8">
                <div className="space-y-2">
                  <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                    Loan-to-Value (current LTV)
                  </p>
                  <p className="text-4xl font-bold">{derived.ltvPct.toFixed(2)}%</p>
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                    CLTV (after requested draw)
                  </p>
                  <p className={`text-4xl font-bold ${derived.cltvValid ? "" : "text-destructive"}`}>
                    {derived.cltvAfterDrawPct.toFixed(2)}%
                  </p>
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                    Tappable Equity (80% CLTV)
                  </p>
                  <p className="text-4xl font-bold text-primary">{money0(derived.tappableEquity)}</p>
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                    Estimated Loan APR
                  </p>
                  <p className="text-4xl font-bold">{derived.estimatedAPR.toFixed(2)}%</p>
                </div>
              </div>

              <div className="mt-8 grid gap-3 sm:flex">
                <Link
                  href={{
                    pathname: "/products",
                    query: {
                      band: creditBand,
                      apr: derived.estimatedAPR.toFixed(2),
                      term: String(termYears || 0),
                      amt: String(desiredDraw || 0),
                      acc: isAccredited ? "yes" : "no",
                      risk: userRiskTolerance,
                    },
                  }}
                >
                  <Button
                    variant="outline"
                    disabled={!canProceed}
                    className="h-11 px-6 font-semibold border-2 bg-transparent"
                  >
                    See Products (with your APR)
                  </Button>
                </Link>
                <Link
                  href={{
                    pathname: "/simulate",
                    query: {
                      apr: derived.estimatedAPR.toFixed(2),
                      term: String(termYears || 0),
                      amt: String(desiredDraw || 0),
                      risk: userRiskTolerance,
                    },
                  }}
                >
                  <Button disabled={!canProceed} className="h-11 px-6 font-semibold shadow-lg shadow-primary/25">
                    Go to Simulator
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
