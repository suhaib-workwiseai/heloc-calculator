/**
 * Products page footnote block.
 * Text (as requested):
 * “Net yields are after assumed 1.75% total fees (0.75% platform + 1.0% advisory).”
 */
export default function ProductsFootnote() {
    return (
      <footer
        aria-label="products footnote"
        className="mt-8 rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-slate-700 dark:border-neutral-800 dark:bg-neutral-900/50 dark:text-neutral-300"
      >
        <p className="text-xs sm:text-sm leading-relaxed">
          <span className="font-medium">Footnote:</span> Net yields are after assumed <span className="font-semibold">1.75%</span> total fees
          {" "}(<span className="whitespace-nowrap">0.75% platform</span> + <span className="whitespace-nowrap">1.0% advisory</span>).
        </p>
      </footer>
    );
  }
  