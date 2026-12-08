import { useEffect, useRef, type ReactNode } from "react";
import type { Item, Label } from "../engine/types";

interface OriginalViewProps {
  originalText: string;
  items: Item[];
  selectedItemId: string | null;
  onSelectItem: (itemId: string) => void;
}

interface HighlightSegment {
  start: number;
  end: number;
  itemId: string;
  label: Label;
  title: string;
}

/**
 * Renders the untouched client request with clickable span highlights.
 * Overlapping spans rule (Section 11): sort by start, keep the earlier span,
 * and skip any overlapping part so every character of originalText renders once.
 */
export function OriginalView({
  originalText,
  items,
  selectedItemId,
  onSelectItem
}: OriginalViewProps) {
  const firstSelectedRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (selectedItemId && firstSelectedRef.current) {
      firstSelectedRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [selectedItemId]);

  const rawSpans: HighlightSegment[] = [];
  for (const item of items) {
    if (item.dismissed || item.spans.length === 0) {
      continue;
    }
    for (const span of item.spans) {
      if (span.start >= 0 && span.end <= originalText.length && span.start < span.end) {
        rawSpans.push({
          start: span.start,
          end: span.end,
          itemId: item.id,
          label: item.label,
          title: item.title
        });
      }
    }
  }

  // Sort by start offset ascending; keep shorter span first when starts tie.
  rawSpans.sort((a, b) => {
    if (a.start !== b.start) {
      return a.start - b.start;
    }
    return a.end - b.end;
  });

  const nodes: ReactNode[] = [];
  let cursor = 0;
  let assignedScrollRef = false;

  for (let i = 0; i < rawSpans.length; i += 1) {
    const seg = rawSpans[i];

    // Overlapping span handling: skip any segment completely covered by an earlier span.
    if (seg.end <= cursor) {
      continue;
    }

    // If a later span partially overlaps an earlier one, skip only the overlapping prefix.
    const effectiveStart = seg.start < cursor ? cursor : seg.start;

    if (effectiveStart > cursor) {
      nodes.push(
        <span key={`plain-${cursor}`}>{originalText.slice(cursor, effectiveStart)}</span>
      );
    }

    const sliceText = originalText.slice(effectiveStart, seg.end);
    const isSelected = seg.itemId === selectedItemId;
    const tagText = seg.label === "confirmed" ? "Confirmed" : seg.label === "unclear" ? "Unclear" : "Missing";
    const attachRef = isSelected && !assignedScrollRef;
    if (attachRef) {
      assignedScrollRef = true;
    }

    nodes.push(
      <button
        key={`hl-${i}-${effectiveStart}-${seg.end}`}
        ref={attachRef ? firstSelectedRef : undefined}
        type="button"
        className={`hl-span hl-${seg.label} ${isSelected ? "is-selected" : ""}`}
        onClick={() => onSelectItem(seg.itemId)}
        aria-pressed={isSelected}
        aria-label={`${tagText}: ${seg.title} — "${sliceText}"`}
      >
        <span className="hl-text">{sliceText}</span>
        <span className="hl-tag">[{tagText}]</span>
      </button>
    );

    cursor = seg.end;
  }

  if (cursor < originalText.length) {
    nodes.push(<span key={`plain-tail-${cursor}`}>{originalText.slice(cursor)}</span>);
  }

  return (
    <section className="card original-view" aria-labelledby="original-heading">
      <div className="panel-header-row">
        <h2 id="original-heading" className="panel-title">
          Original client wording
        </h2>
        <div className="legend-row" aria-label="Highlight key">
          <span className="badge badge-confirmed">✓ Confirmed</span>
          <span className="badge badge-unclear">? Unclear</span>
        </div>
      </div>

      <p className="helper-note">
        Text is shown verbatim. Click any highlighted quote to focus its review item.
      </p>

      <div className="original-text-box" role="region" aria-label="Highlighted client request">
        {nodes}
      </div>
    </section>
  );
}
