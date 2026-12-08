import type { AnalysisMode } from "../engine/types";

interface CountsBarProps {
  mode: AnalysisMode;
  confirmed: number;
  unclear: number;
  missing: number;
  quotesFound: number;
  quotesTotal: number;
  downgraded: number;
  rejectedCandidates: number;
}

/**
 * Displays the active mode badge, item counts, and quote verification tallies
 * (Section 7). Never displays a readiness verdict, percentage, or score (C8).
 */
export function CountsBar({
  mode,
  confirmed,
  unclear,
  missing,
  quotesFound,
  quotesTotal,
  downgraded,
  rejectedCandidates
}: CountsBarProps) {
  const modeLabel =
    mode === "ai_assisted"
      ? "AI-assisted extraction, rule-checked evidence"
      : "Rules-only analysis";

  return (
    <section className="card counts-bar" aria-label="Analysis counts">
      <div className="counts-header-row">
        <h2 className="panel-title">Summary</h2>
        <span className={`mode-badge ${mode === "ai_assisted" ? "is-ai" : "is-rules"}`}>
          {modeLabel}
        </span>
      </div>

      <div className="counts-metrics-row">
        <div className="metric-pill metric-confirmed">
          <span className="metric-value">{confirmed}</span>
          <span className="metric-label">✓ Confirmed</span>
        </div>

        <div className="metric-pill metric-unclear">
          <span className="metric-value">{unclear}</span>
          <span className="metric-label">? Unclear</span>
        </div>

        <div className="metric-pill metric-missing">
          <span className="metric-value">{missing}</span>
          <span className="metric-label">○ Missing</span>
        </div>
      </div>

      <div className="quote-checks-meta">
        <p className="quote-check-line">
          Quotes found in original text: {quotesFound} of {quotesTotal}
          {downgraded > 0 ? ` (${downgraded} downgraded during quote check)` : ""}
        </p>

        {mode === "ai_assisted" && (
          <p className="quote-check-line">
            AI candidates rejected (quote not found): {rejectedCandidates}
          </p>
        )}
      </div>
    </section>
  );
}
