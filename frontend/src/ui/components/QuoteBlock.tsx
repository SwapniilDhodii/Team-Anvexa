import type { ReactNode } from "react";

interface QuoteBlockProps {
  label?: string;
  quote: string;
  meta?: string | null;
  action?: ReactNode;
  className?: string;
}

/**
 * Displays verbatim client wording inside a styled quote block without alteration.
 * Renders plain React text nodes only (zero HTML injection).
 */
export function QuoteBlock({
  label = "Quote",
  quote,
  meta,
  action,
  className = ""
}: QuoteBlockProps) {
  return (
    <div className={`br-quote-block ${className}`.trim()}>
      <div className="br-quote-header">
        <span className="br-quote-label">{label}</span>
        {meta && <span className="br-quote-meta">{meta}</span>}
        {action && <div className="br-quote-action">{action}</div>}
      </div>
      <blockquote className="br-quote-body">“{quote}”</blockquote>
    </div>
  );
}
