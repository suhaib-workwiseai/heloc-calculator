export function Footer() {
  return (
    <footer className="border-t border-border bg-card mt-16">
      <div className="container mx-auto px-4 py-8">
        <div className="space-y-4 text-sm text-muted-foreground">
          <p className="font-semibold text-foreground">Important Disclaimers</p>
          <p>
            <strong>Not Financial Advice:</strong> This tool is for informational purposes only and does not constitute
            financial, investment, or legal advice. Consult with qualified professionals before making any financial
            decisions.
          </p>
          <p>
            <strong>Estimates Only:</strong> All calculations, APRs, and investment returns shown are estimates and may
            not reflect actual market conditions or individual circumstances. Actual rates and returns may vary
            significantly.
          </p>
          <p>
            <strong>Risk Warning:</strong> All investments carry risk, including the potential loss of principal. Past
            performance does not guarantee future results. Home equity loans put your property at risk if you cannot
            make payments.
          </p>
          <p className="text-xs pt-4 border-t border-border">
            © {new Date().getFullYear()} Tappable. This is a demonstration application.
          </p>
        </div>
      </div>
    </footer>
  )
}
