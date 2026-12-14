import { memo, useMemo, type ReactNode, type RefObject } from "react";
import { Icon } from "../components/ui/Icon";
import type { Label } from "../engine/types";

export interface HighlightSegment {
  start: number;
  end: number;
  itemId: string;
  label: Label;
  title: string;
}

export interface SearchMatchRange {
  start: number;
  end: number;
}

interface HighlightedTextProps {
  text: string;
  segments: HighlightSegment[];
  selectedItemId?: string | null;
  onSelectItem?: (itemId: string) => void;
  firstSelectedRef?: RefObject<HTMLButtonElement>;
  searchRanges?: SearchMatchRange[];
  activeSearchIndex?: number;
}

function renderPlainWithSearch(
  text: string,
  sliceStart: number,
  sliceEnd: number,
  searchRanges: SearchMatchRange[],
  activeSearchIndex: number
): ReactNode {
  if (searchRanges.length === 0) {
    return <span key={`plain-${sliceStart}`}>{text.slice(sliceStart, sliceEnd)}</span>;
  }

  const parts: ReactNode[] = [];
  let pos = sliceStart;

  for (let i = 0; i < searchRanges.length; i += 1) {
    const match = searchRanges[i];
    if (!match) {
      continue;
    }
    if (match.end <= sliceStart) {
      continue;
    }
    if (match.start >= sliceEnd) {
      break;
    }

    const hitStart = Math.max(sliceStart, match.start);
    const hitEnd = Math.min(sliceEnd, match.end);
    if (hitStart <= pos && hitEnd <= pos) {
      continue;
    }
    const clampedStart = Math.max(pos, hitStart);
    if (clampedStart > pos) {
      parts.push(<span key={`p-${pos}`}>{text.slice(pos, clampedStart)}</span>);
    }
    if (hitEnd > clampedStart) {
      const isCurrent = i === activeSearchIndex;
      parts.push(
        <mark
          key={`sm-${i}-${clampedStart}`}
          className={`hl-search-match ${isCurrent ? "is-active-search" : ""}`.trim()}
          data-search-active={isCurrent ? "true" : undefined}
        >
          {text.slice(clampedStart, hitEnd)}
        </mark>
      );
      pos = hitEnd;
    }
  }

  if (pos < sliceEnd) {
    parts.push(<span key={`p-end-${pos}`}>{text.slice(pos, sliceEnd)}</span>);
  }

  return <span key={`plain-${sliceStart}`}>{parts}</span>;
}

const EMPTY_SEARCH_RANGES: SearchMatchRange[] = [];

/**
 * Memoized plain-text node highlighter (React text nodes only, never raw HTML injection).
 * Uses distinct underline styling + inline SVG icon + visible status word so
 * meaning never relies on colour alone.
 */
export const HighlightedText = memo(function HighlightedText({
  text,
  segments,
  selectedItemId = null,
  onSelectItem,
  firstSelectedRef,
  searchRanges = EMPTY_SEARCH_RANGES,
  activeSearchIndex = -1
}: HighlightedTextProps) {
  const validSegments = useMemo(() => {
    const filtered = segments.filter(
      (s) => s.start >= 0 && s.end <= text.length && s.start < s.end
    );
    filtered.sort((a, b) => (a.start !== b.start ? a.start - b.start : a.end - b.end));
    return filtered;
  }, [segments, text.length]);

  const nodes = useMemo(() => {
    const out: ReactNode[] = [];
    let cursor = 0;
    let assignedScrollRef = false;
    const activeMatch =
      activeSearchIndex >= 0 && activeSearchIndex < searchRanges.length
        ? searchRanges[activeSearchIndex] ?? null
        : null;

    for (let i = 0; i < validSegments.length; i += 1) {
      const seg = validSegments[i];
      if (!seg) {
        continue;
      }

      if (seg.end <= cursor) {
        continue;
      }

      const effectiveStart = seg.start < cursor ? cursor : seg.start;
      if (effectiveStart > cursor) {
        out.push(
          renderPlainWithSearch(text, cursor, effectiveStart, searchRanges, activeSearchIndex)
        );
      }

      const sliceText = text.slice(effectiveStart, seg.end);
      const isSelected = seg.itemId === selectedItemId;
      const hasSearchHit = searchRanges.some(
        (m) => m.start < seg.end && m.end > effectiveStart
      );
      const isActiveSearchHit = Boolean(
        activeMatch && activeMatch.start < seg.end && activeMatch.end > effectiveStart
      );
      const tagText =
        seg.label === "confirmed"
          ? "Confirmed"
          : seg.label === "unclear"
            ? "Unclear"
            : "Missing";
      const iconName =
        seg.label === "confirmed"
          ? "check"
          : seg.label === "unclear"
            ? "question"
            : "dashedCircle";

      if (onSelectItem) {
        const attachRef = isSelected && !assignedScrollRef;
        if (attachRef) {
          assignedScrollRef = true;
        }

        out.push(
          <button
            key={`hl-${i}-${effectiveStart}-${seg.end}`}
            ref={attachRef ? firstSelectedRef : undefined}
            type="button"
            data-highlight-item-id={seg.itemId}
            data-search-active={isActiveSearchHit ? "true" : undefined}
            className={`hl-span hl-${seg.label} ${isSelected ? "is-selected" : ""} ${
              hasSearchHit ? "is-search-hit" : ""
            } ${isActiveSearchHit ? "is-active-search" : ""}`.trim()}
            onClick={() => onSelectItem(seg.itemId)}
            aria-pressed={isSelected}
            aria-label={`${tagText}: ${seg.title} — "${sliceText}"`}
          >
            <span className="hl-text">{sliceText}</span>
            <span className="hl-tag">
              <Icon name={iconName} size={12} />
              <span>{tagText}</span>
            </span>
          </button>
        );
      } else {
        out.push(
          <mark
            key={`hl-mark-${i}-${effectiveStart}-${seg.end}`}
            className={`hl-span hl-static hl-${seg.label} ${
              hasSearchHit ? "is-search-hit" : ""
            }`.trim()}
          >
            <span className="hl-text">{sliceText}</span>
            <span className="hl-tag">
              <Icon name={iconName} size={12} />
              <span>{tagText}</span>
            </span>
          </mark>
        );
      }

      cursor = seg.end;
    }

    if (cursor < text.length) {
      out.push(renderPlainWithSearch(text, cursor, text.length, searchRanges, activeSearchIndex));
    }

    return out;
  }, [
    text,
    validSegments,
    selectedItemId,
    onSelectItem,
    firstSelectedRef,
    searchRanges,
    activeSearchIndex
  ]);

  return <>{nodes}</>;
});
