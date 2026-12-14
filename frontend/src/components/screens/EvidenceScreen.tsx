import { useEffect, useMemo, useRef, useState } from "react";
import type { Item, SourceTextEntry } from "../../engine/types";
import {
  HighlightedText,
  type HighlightSegment,
  type SearchMatchRange
} from "../../ui/HighlightedText";
import { QuoteBlock } from "../../ui/components/QuoteBlock";
import { ProvenanceChip } from "../../ui/components/ProvenanceChip";
import {
  extractContradictionQuotes,
  formatSpanOffset,
  getSingleQuoteHeading,
  isContradictionItem
} from "../../ui/components/itemDisplay";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Dialog } from "../ui/Dialog";
import { EmptyState } from "../ui/EmptyState";
import { Field } from "../ui/Field";
import { Icon } from "../ui/Icon";
import { RiskBadge } from "../ui/RiskBadge";
import { StatusBadge } from "../ui/StatusBadge";
import { Tabs } from "../ui/Tabs";

type EvidenceMobilePane = "original" | "findings";

interface EvidenceScreenProps {
  originalText: string;
  texts: SourceTextEntry[];
  items: Item[];
  selectedItemId: string | null;
  onSelectItem: (itemId: string) => void;
  onFlagAsWrong: (itemId: string, note: string) => { ok: boolean; message?: string };
  onRestoreItem: (itemId: string) => void;
  onOpenRequirements: () => void;
  onStartNewAnalysis: () => void;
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

function scrollChildInsideBox(container: HTMLElement | null, child: HTMLElement | null) {
  if (!container || !child || typeof container.scrollTo !== "function") {
    return;
  }
  const containerTop = container.scrollTop;
  const containerBottom = containerTop + container.clientHeight;
  const childTop = child.offsetTop - container.offsetTop;
  const childBottom = childTop + child.offsetHeight;
  if (childTop < containerTop) {
    container.scrollTo({ top: Math.max(0, childTop - 16), behavior: getScrollBehavior() });
  } else if (childBottom > containerBottom) {
    container.scrollTo({
      top: Math.max(0, childBottom - container.clientHeight + 16),
      behavior: getScrollBehavior()
    });
  }
}

/**
 * `S6` Evidence: Two-region desktop layout (Original text on left using React text nodes,
 * Findings list on right) switching cleanly to "Original" | "Findings" tabs on mobile (<640px).
 * Selecting a finding scrolls to & emphasises its span; selecting a span selects & scrolls its finding.
 */
export function EvidenceScreen({
  originalText,
  texts,
  items,
  selectedItemId,
  onSelectItem,
  onFlagAsWrong,
  onRestoreItem,
  onOpenRequirements,
  onStartNewAnalysis
}: EvidenceScreenProps) {
  const [mobilePane, setMobilePane] = useState<EvidenceMobilePane>("original");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [activeMatchIndex, setActiveMatchIndex] = useState<number>(-1);
  const [flagDialogItem, setFlagDialogItem] = useState<Item | null>(null);
  const [flagNote, setFlagNote] = useState<string>("");
  const [flagError, setFlagError] = useState<string | null>(null);

  const firstSelectedSpanRef = useRef<HTMLButtonElement | null>(null);
  const originalBoxRef = useRef<HTMLDivElement | null>(null);
  const findingCardRefs = useRef<Map<string, HTMLLIElement | null>>(new Map());

  const requestSpans = useMemo<HighlightSegment[]>(() => {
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

  const orderedFindings = useMemo(() => {
    return [...items].sort((a, b) => {
      const aSpan = a.spans[0]?.start ?? Number.MAX_SAFE_INTEGER;
      const bSpan = b.spans[0]?.start ?? Number.MAX_SAFE_INTEGER;
      return aSpan - bSpan;
    });
  }, [items]);

  const searchRanges = useMemo<SearchMatchRange[]>(() => {
    const needle = searchQuery.trim().toLowerCase();
    if (!needle) {
      return [];
    }
    const hay = originalText.toLowerCase();
    const matches: SearchMatchRange[] = [];
    let fromIdx = 0;
    while (fromIdx < hay.length) {
      const hit = hay.indexOf(needle, fromIdx);
      if (hit === -1) {
        break;
      }
      matches.push({ start: hit, end: hit + needle.length });
      fromIdx = hit + Math.max(1, needle.length);
    }
    return matches;
  }, [originalText, searchQuery]);

  useEffect(() => {
    setActiveMatchIndex(searchRanges.length > 0 ? 0 : -1);
  }, [searchQuery, searchRanges.length]);

  useEffect(() => {
    if (activeMatchIndex < 0 || !originalBoxRef.current) {
      return;
    }
    const el = originalBoxRef.current.querySelector<HTMLElement>('[data-search-active="true"]');
    scrollChildInsideBox(originalBoxRef.current, el);
  }, [activeMatchIndex]);

  useEffect(() => {
    if (!selectedItemId) {
      return;
    }
    const targetItem = items.find((i) => i.id === selectedItemId);
    const hasRequestSpans = Boolean(
      targetItem?.spans.some((s) => (s.textId ?? "request") === "request")
    );
    if (!hasRequestSpans && typeof window !== "undefined" && window.innerWidth < 640) {
      setMobilePane("findings");
      return;
    }
    scrollChildInsideBox(originalBoxRef.current, firstSelectedSpanRef.current);
  }, [selectedItemId, items]);

  if (!originalText.trim()) {
    return (
      <EmptyState
        title="No source text yet"
        body="Nothing here yet. Paste a client message to start."
        action={
          <Button variant="primary" icon="plus" onClick={onStartNewAnalysis}>
            New Analysis
          </Button>
        }
      />
    );
  }

  const effectiveSelectedId = selectedItemId ?? orderedFindings[0]?.id ?? null;

  function handleSelectFromSpan(itemId: string) {
    onSelectItem(itemId);
    const cardEl = findingCardRefs.current.get(itemId);
    if (cardEl && typeof cardEl.scrollIntoView === "function") {
      cardEl.scrollIntoView({ behavior: getScrollBehavior(), block: "nearest" });
    }
    if (typeof window !== "undefined" && window.innerWidth < 640) {
      setMobilePane("findings");
    }
  }

  function handleSelectFromFinding(itemId: string) {
    onSelectItem(itemId);
    if (typeof window !== "undefined" && window.innerWidth < 640) {
      setMobilePane("original");
    }
  }

  function stepSearch(delta: 1 | -1) {
    if (searchRanges.length === 0) {
      return;
    }
    setActiveMatchIndex((prev) => {
      const current = prev < 0 ? 0 : prev;
      return (current + delta + searchRanges.length) % searchRanges.length;
    });
  }

  function handleConfirmFlag() {
    if (!flagDialogItem) {
      return;
    }
    const res = onFlagAsWrong(flagDialogItem.id, flagNote);
    if (!res.ok) {
      setFlagError(res.message ?? "Enter a note explaining why this finding is wrong.");
      return;
    }
    setFlagDialogItem(null);
    setFlagNote("");
    setFlagError(null);
  }

  const trimmedQuery = searchQuery.trim();
  const searchStatusText =
    trimmedQuery.length === 0
      ? ""
      : searchRanges.length === 0
        ? "No matching text in the original message."
        : `Match ${activeMatchIndex + 1} of ${searchRanges.length}`;

  return (
    <div className="br-screen-stack">
      <div className="br-evidence-mobile-tabs">
        <Tabs
          ariaLabel="Evidence views"
          activeId={mobilePane}
          onChange={setMobilePane}
          options={[
            { id: "original", label: "Original" },
            { id: "findings", label: "Findings", count: orderedFindings.length }
          ]}
        />
      </div>

      <div className={`br-evidence-two-col is-mobile-${mobilePane}`}>
        <section
          id="evidence-original-pane"
          className="br-evidence-pane-left"
          aria-labelledby="evidence-original-heading"
        >
          <Card
            title="Original message"
            description="Read-only client text. Highlighted phrases use underlines plus icons; select any phrase to highlight its finding."
            headingId="evidence-original-heading"
            actions={
              <div className="legend-row" aria-label="Highlight key">
                <StatusBadge status="confirmed" />
                <StatusBadge status="unclear" />
              </div>
            }
          >
            <div className="br-screen-stack">
              <div className="br-original-search-bar">
                <label htmlFor="evidence-original-search" className="sr-only">
                  Search original message
                </label>
                <div className="br-search-input-wrap">
                  <Icon name="search" size={16} />
                  <input
                    id="evidence-original-search"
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

              {searchStatusText && (
                <div className="br-search-status" role="status" aria-live="polite">
                  {searchStatusText}
                </div>
              )}

              <div
                ref={originalBoxRef}
                className="original-text-box"
                role="region"
                aria-label="Client wording with highlighted spans"
              >
                <HighlightedText
                  text={originalText}
                  segments={requestSpans}
                  selectedItemId={effectiveSelectedId}
                  onSelectItem={handleSelectFromSpan}
                  firstSelectedRef={firstSelectedSpanRef}
                  searchRanges={searchRanges}
                  activeSearchIndex={activeMatchIndex}
                />
              </div>
            </div>
          </Card>
        </section>

        <section
          id="evidence-findings-pane"
          className="br-evidence-pane-right"
          aria-labelledby="evidence-findings-heading"
        >
          <Card
            title={`Findings (${orderedFindings.length})`}
            description="Select a finding to scroll to and highlight its quote in the original message."
            headingId="evidence-findings-heading"
            actions={
              <Button variant="secondary" size="sm" onClick={onOpenRequirements}>
                Open Requirements
              </Button>
            }
          >
            {orderedFindings.length === 0 ? (
              <EmptyState
                title="No findings extracted yet"
                body="Run an analysis to populate findings linked to original text."
              />
            ) : (
              <ul className="br-evidence-findings-list">
                {orderedFindings.map((item) => {
                  const isSelected = item.id === effectiveSelectedId;
                  const isMissing = item.label === "missing";
                  const isContradiction = isContradictionItem(item);
                  const contradictionSides = isMissing
                    ? []
                    : extractContradictionQuotes(item, originalText, texts);
                  const primarySpan = item.spans[0];

                  return (
                    <li
                      key={item.id}
                      ref={(el) => {
                        findingCardRefs.current.set(item.id, el);
                      }}
                      className={`br-evidence-finding-card ${isSelected ? "is-selected" : ""}`.trim()}
                    >
                      <div className="item-top-row">
                        <div className="item-badges">
                          <StatusBadge status={item.label} />
                          <span className="decision-tag">{item.decision}</span>
                          {item.label !== "confirmed" && item.risk && (
                            <RiskBadge level={item.risk.level} setByUser={item.risk.setByUser} />
                          )}
                          {item.isExclusion && <StatusBadge status="exclusion" />}
                          {item.dismissed && (
                            <StatusBadge tone="neutral" icon="slash">
                              Dismissed
                            </StatusBadge>
                          )}
                        </div>
                        <div className="item-meta-tags">
                          <ProvenanceChip kind={item.source} />
                          <ProvenanceChip kind={item.origin} />
                        </div>
                      </div>

                      <button
                        type="button"
                        className="item-title-btn"
                        aria-pressed={isSelected}
                        onClick={() => handleSelectFromFinding(item.id)}
                      >
                        {item.title}
                      </button>

                      {isMissing ? (
                        <p className="item-missing-note">Not mentioned. No quote.</p>
                      ) : isContradiction && contradictionSides.length >= 2 ? (
                        <div className="br-contradiction-pair">
                          {contradictionSides.map((side) => (
                            <QuoteBlock
                              key={side.label}
                              label={side.label}
                              quote={side.quote}
                              meta={side.offsetLabel}
                            />
                          ))}
                        </div>
                      ) : item.quote !== null ? (
                        <QuoteBlock
                          label={getSingleQuoteHeading(item)}
                          quote={item.quote}
                          meta={primarySpan ? formatSpanOffset(primarySpan) : null}
                        />
                      ) : null}

                      {item.reason && <p className="item-reason">{item.reason}</p>}
                      {item.aiNote && (
                        <p className="item-ai-note">
                          <strong>AI note (not evidence):</strong> {item.aiNote}
                        </p>
                      )}

                      <div className="item-actions">
                        {primarySpan && (
                          <Button
                            variant="secondary"
                            size="sm"
                            icon="eye"
                            onClick={() => handleSelectFromFinding(item.id)}
                          >
                            Focus span
                          </Button>
                        )}
                        {!item.dismissed ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            icon="warning"
                            onClick={() => {
                              setFlagError(null);
                              setFlagNote(item.note);
                              setFlagDialogItem(item);
                            }}
                          >
                            Flag as wrong
                          </Button>
                        ) : (
                          <Button
                            variant="secondary"
                            size="sm"
                            icon="undo"
                            onClick={() => onRestoreItem(item.id)}
                          >
                            Restore
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </section>
      </div>

      <Dialog
        open={Boolean(flagDialogItem)}
        title="Flag finding as wrong"
        onClose={() => setFlagDialogItem(null)}
        actions={
          <>
            <Button variant="ghost" onClick={() => setFlagDialogItem(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={handleConfirmFlag}>
              Confirm flag as wrong
            </Button>
          </>
        }
      >
        <div className="br-screen-stack">
          <p className="br-panel-copy">
            Dismisses this finding with your note while keeping the original client wording untouched.
          </p>
          <Field
            id="evidence-flag-note"
            label="Reason this finding is wrong"
            required
            error={flagError}
          >
            {({ inputId, describedBy, invalid }) => (
              <input
                id={inputId}
                type="text"
                className={`br-text-input ${invalid ? "is-invalid" : ""}`.trim()}
                value={flagNote}
                placeholder="e.g. Refers to an old system, not part of this build."
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
                onChange={(e) => {
                  setFlagNote(e.target.value);
                  if (flagError) {
                    setFlagError(null);
                  }
                }}
              />
            )}
          </Field>
        </div>
      </Dialog>
    </div>
  );
}
