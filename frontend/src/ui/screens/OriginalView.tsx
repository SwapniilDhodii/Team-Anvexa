import { useEffect, useMemo, useRef, useState } from "react";
import type { Item } from "../../engine/types";
import { HighlightedText, type HighlightSegment, type SearchMatchRange } from "../HighlightedText";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { Button } from "../../components/ui/Button";
import { Icon } from "../../components/ui/Icon";

interface OriginalViewProps {
  originalText: string;
  items: Item[];
  selectedItemId: string | null;
  onSelectItem: (itemId: string) => void;
}

function getScrollBehavior(): ScrollBehavior {
  if (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return "auto";
  }
  return "smooth";
}

function scrollInsideBox(container: HTMLElement | null, child: HTMLElement | null) {
  if (!container || !child || typeof container.scrollTo !== "function") {
    return;
  }
  const top = child.offsetTop - container.offsetTop;
  const bottom = top + child.offsetHeight;
  if (top < container.scrollTop) {
    container.scrollTo({ top: Math.max(0, top - 12), behavior: getScrollBehavior() });
  } else if (bottom > container.scrollTop + container.clientHeight) {
    container.scrollTo({
      top: Math.max(0, bottom - container.clientHeight + 12),
      behavior: getScrollBehavior()
    });
  }
}

/**
 * Renders the untouched client request with clickable/keyboard-focusable span highlights
 * strictly matching `"request"` spans, plus case-insensitive text search and Prev/Next jump.
 */
export function OriginalView({
  originalText,
  items,
  selectedItemId,
  onSelectItem
}: OriginalViewProps) {
  const firstSelectedRef = useRef<HTMLButtonElement | null>(null);
  const textBoxRef = useRef<HTMLDivElement | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [activeMatchIndex, setActiveMatchIndex] = useState<number>(-1);

  useEffect(() => {
    if (selectedItemId) {
      scrollInsideBox(textBoxRef.current, firstSelectedRef.current);
    }
  }, [selectedItemId]);

  const segments = useMemo<HighlightSegment[]>(() => {
    const out: HighlightSegment[] = [];
    for (const item of items) {
      if (item.dismissed || item.spans.length === 0) {
        continue;
      }
      for (const span of item.spans) {
        if (
          (span.textId ?? "request") === "request" &&
          span.start >= 0 &&
          span.end <= originalText.length &&
          span.start < span.end
        ) {
          out.push({
            start: span.start,
            end: span.end,
            itemId: item.id,
            label: item.label,
            title: item.title
          });
        }
      }
    }
    return out;
  }, [items, originalText.length]);

  const searchRanges = useMemo<SearchMatchRange[]>(() => {
    const needle = searchQuery.trim().toLowerCase();
    if (!needle) {
      return [];
    }
    const haystack = originalText.toLowerCase();
    const matches: SearchMatchRange[] = [];
    let fromIndex = 0;
    while (fromIndex < haystack.length) {
      const idx = haystack.indexOf(needle, fromIndex);
      if (idx === -1) {
        break;
      }
      matches.push({ start: idx, end: idx + needle.length });
      fromIndex = idx + Math.max(1, needle.length);
    }
    return matches;
  }, [originalText, searchQuery]);

  useEffect(() => {
    setActiveMatchIndex(searchRanges.length > 0 ? 0 : -1);
  }, [searchQuery, searchRanges.length]);

  useEffect(() => {
    if (activeMatchIndex < 0 || !textBoxRef.current) {
      return;
    }
    const activeEl = textBoxRef.current.querySelector<HTMLElement>('[data-search-active="true"]');
    scrollInsideBox(textBoxRef.current, activeEl);
  }, [activeMatchIndex]);

  function stepSearch(delta: 1 | -1) {
    if (searchRanges.length === 0) {
      return;
    }
    setActiveMatchIndex((prev) => {
      const current = prev < 0 ? 0 : prev;
      return (current + delta + searchRanges.length) % searchRanges.length;
    });
  }

  const trimmedQuery = searchQuery.trim();
  const searchStatusText =
    trimmedQuery.length === 0
      ? ""
      : searchRanges.length === 0
        ? "No matching text found in the original message."
        : `Match ${activeMatchIndex + 1} of ${searchRanges.length}`;

  return (
    <section
      id="original-request-region"
      className="card original-view"
      aria-labelledby="original-heading"
    >
      <div className="panel-header-row">
        <h2 id="original-heading" className="panel-title">
          Original message
        </h2>
        <div className="legend-row" aria-label="Highlight key">
          <StatusBadge tone="confirmed" icon="check">
            Confirmed
          </StatusBadge>
          <StatusBadge tone="unclear" icon="question">
            Unclear
          </StatusBadge>
        </div>
      </div>

      <p className="helper-note">
        Client wording is shown verbatim. Select any highlighted phrase to focus its finding card.
      </p>

      <div className="br-original-search-bar">
        <label htmlFor="original-search-input" className="sr-only">
          Search original message
        </label>
        <div className="br-search-input-wrap">
          <Icon name="search" size={16} />
          <input
            id="original-search-input"
            type="search"
            className="br-text-input br-search-input"
            placeholder="Search original..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        {searchRanges.length > 0 && (
          <div className="br-search-nav">
            <Button
              variant="secondary"
              size="sm"
              icon="chevronLeft"
              aria-label="Previous search match"
              onClick={() => stepSearch(-1)}
            >
              Prev
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon="chevronRight"
              aria-label="Next search match"
              onClick={() => stepSearch(1)}
            >
              Next
            </Button>
          </div>
        )}
      </div>

      <div className="br-search-status" role="status" aria-live="polite" aria-atomic="true">
        {searchStatusText}
      </div>

      <div
        ref={textBoxRef}
        className="original-text-box"
        role="region"
        aria-label="Highlighted client request"
      >
        <HighlightedText
          text={originalText}
          segments={segments}
          selectedItemId={selectedItemId}
          onSelectItem={onSelectItem}
          firstSelectedRef={firstSelectedRef}
          searchRanges={searchRanges}
          activeSearchIndex={activeMatchIndex}
        />
      </div>
    </section>
  );
}
