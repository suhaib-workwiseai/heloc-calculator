// app/products/[id]/page.tsx
"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useSearchParams, useParams } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import investmentsData from "@/data/investments.json";
import creditBands from "@/data/credit-bands.json";

type BandKey = "excellent" | "good" | "fair" | "poor";
const aprFromBand = (band: BandKey, table: any) => Number(table?.[band]?.baseAPR ?? 8.5);

export default function ProductDetailPage() {
  const params = useParams<{ id: string }>();
  const qp = useSearchParams();

  const band = (qp.get("band") as BandKey) || "good";
  const termYears = qp.get("term") ? Number(qp.get("term")) : 3;
  const aprFromUrl = qp.get("apr");
  const apr = aprFromUrl ? Number(aprFromUrl) : aprFromBand(band, creditBands);

  const product = useMemo(
    () => (investmentsData as any).investments.find((p: any) => String(p.id) === String(params.id)),
    [params.id]
  );

  if (!product) {
    return (
      <div className="container mx-auto px-4 py-12">
        <Card>
          <CardHeader>
            <CardTitle>Product not found</CardTitle>
            <CardDescription>Try going back to the catalog.</CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/products"><Button>Back to Products</Button></Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const spread = Number(product.netReturn) - apr;

  return (
    <div className="container mx-auto px-4 py-12">
      <div className="max-w-4xl mx-auto space-y-6">
        <Link href="/products"><Button variant="ghost">← Back</Button></Link>

        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">{product.name}</CardTitle>
            <CardDescription>{product.category} • {product.manager}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {product.description && <p className="text-muted-foreground">{product.description}</p>}

            <div className="grid md:grid-cols-2 gap-4 text-sm">
              <div><span className="text-muted-foreground">Net Return:</span> <span className="font-medium">{product.netReturn}%</span></div>
              <div><span className="text-muted-foreground">Gross Return:</span> <span className="font-medium">{product.grossReturn}%</span></div>
              {"feesBps" in product && <div><span className="text-muted-foreground">Total Fees:</span> <span className="font-medium">{product.feesBps} bps</span></div>}
              {"mgmtFeeBps" in product && <div><span className="text-muted-foreground">Mgmt Fee:</span> <span className="font-medium">{product.mgmtFeeBps} bps</span></div>}
              {"otherFeesBps" in product && <div><span className="text-muted-foreground">Other Fees:</span> <span className="font-medium">{product.otherFeesBps} bps</span></div>}

              <div><span className="text-muted-foreground">Liquidity:</span> <span className="font-medium">{product.liquidity}</span></div>
              {"distribution" in product && <div><span className="text-muted-foreground">Distributions:</span> <span className="font-medium">{product.distribution}</span></div>}
              <div><span className="text-muted-foreground">Term:</span> <span className="font-medium">{product.termYears}y</span></div>
              <div><span className="text-muted-foreground">Lockup:</span> <span className="font-medium">{product.lockupMonths ? `${product.lockupMonths} months` : "None"}</span></div>

              <div><span className="text-muted-foreground">Risk:</span> <span className="font-medium">{product.risk}</span></div>
              {"volatility" in product && <div><span className="text-muted-foreground">Volatility:</span> <span className="font-medium">{product.volatility}</span></div>}
              {"trackRecordYears" in product && <div><span className="text-muted-foreground">Track Record:</span> <span className="font-medium">{product.trackRecordYears} yrs</span></div>}
              {"benchmark" in product && <div className="md:col-span-2"><span className="text-muted-foreground">Benchmark:</span> <span className="font-medium">{product.benchmark}</span></div>}

              {"minInvestment" in product && <div><span className="text-muted-foreground">Minimum:</span> <span className="font-medium">${product.minInvestment?.toLocaleString?.() ?? product.minInvestment}</span></div>}
              <div><span className="text-muted-foreground">Accredited:</span> <span className="font-medium">{product.accredited ? "Required" : "Not required"}</span></div>

              <div className="md:col-span-2"><span className="text-muted-foreground">Spread vs Your APR:</span> <span className="font-medium">{spread.toFixed(1)}%</span></div>
            </div>

            {Array.isArray(product.composition) && product.composition.length > 0 && (
              <div>
                <div className="text-muted-foreground mb-1">Composition</div>
                <ul className="list-disc ml-5">
                  {product.composition.map((c: string, i: number) => <li key={i}>{c}</li>)}
                </ul>
              </div>
            )}

            {"riskRationale" in product && (
              <div>
                <div className="text-muted-foreground mb-1">Risk Rationale</div>
                <p>{product.riskRationale}</p>
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <Link href={{ pathname: "/simulate", query: { product: product.id, band, apr: apr.toFixed(2), term: termYears } }}>
                <Button>Simulate</Button>
              </Link>
              {product.managerContact ? (
                <a href={product.managerContact}><Button variant="outline">Inquire</Button></a>
              ) : (
                <a href={`mailto:hello@tappable.ai?subject=Inquiry%3A%20${encodeURIComponent(product.name)}`}><Button variant="outline">Inquire</Button></a>
              )}
              {product.docsUrl && (
                <a href={product.docsUrl}><Button variant="ghost">Docs</Button></a>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
