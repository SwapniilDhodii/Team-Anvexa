import { useMemo, useState } from "react";
import type {
  DecisionId,
  FlagType,
  HistoryEntry,
  Item,
  Label,
  RiskLevel,
  SourceTextEntry
} from "../../engine/types";
import { RISK_LABELS } from "../../data/riskRules";
import type { ReviewMutationResult } from "../../ui/components/reviewMutations";
import { QuoteBlock } from "../../ui/components/QuoteBlock";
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
import { LiveRegion } from "../ui/LiveRegion";
import { Notice } from "../ui/Notice";
import { RiskBadge } from "../ui/RiskBadge";
import { Select } from "../ui/Select";
import { StatusBadge } from "../ui/StatusBadge";
import { Tabs, type TabOption } from "../ui/Tabs";

export type RequirementsLabelFilter = "all" | "confirmed" | "unclear" | "missing";

type FocusFilter = "all" | "exclusions" | "contradictions" | "user_edit" | "dismissed";

const DECISIONS: readonly DecisionId[] = [
  "DELIVERABLE",
  "PAGES",
  "FEATURES",
  "CONTENT",
  "STYLE",
  "DEADLINE",
  "BUDGET",
  "REVISIONS",
  "DONE"
];

const FLAG_DISPLAY_LABELS: Record<FlagType, string> = {
  vague: "vague",
  conditional: "conditional",
  negation: "negation",
  contradiction: "contradiction",
  pronoun: "pronoun",
  approximate: "approximate quantity",
  relative_date: "relative date",
  ambiguous_date: "ambiguous date",
  contrast: "contrast"
};

interface RequirementsScreenProps {
  items: Item[];
  originalText: string;
  texts: SourceTextEntry[];
  history: HistoryEntry[];
  filter: RequirementsLabelFilter;
  onChangeFilter: (next: RequirementsLabelFilter) => void;
  onInspectEvidence: (itemId: string) => void;
  onAskQuestion?: (item: Item) => void;
  onEditWording: (params: {
    targetItemId: string;
    nextTitle: string;
    nextNote: string;
  }) => ReviewMutationResult;
  onReclassifySetByYou: (params: {
    sourceItemId: string;
    nextLabel: Label;
    nextIsExclusion: boolean;
    nextTitle: string;
    reason: string;
  }) => ReviewMutationResult;
  onAddUserRequirement: (params: {
    decision: DecisionId;
    label: Label;
    title: string;
    isExclusion: boolean;
    note: string;
  }) => ReviewMutationResult;
  onDismissItem: (itemId: string) => void;
  onRestoreItem: (itemId: string) => void;
  onOverrideRisk?: (itemId: string, nextLevel: RiskLevel) => void;
  onUndoLast: () => void;
  onStartNewAnalysis: () => void;
}

function formatHistoryKind(kind: HistoryEntry["kind"]): string {
  switch (kind) {
    case "user_edit":
      return "User edit";
    case "reply_accepted":
      return "Reply accepted";
    case "change_accepted":
      return "Change accepted";
  }
}

/**
 * `S5` Requirements: All / Confirmed / Unclear / Missing filter tabs, non-destructive
 * inline edits ("Set by you"), explicit language flags, risk badge on unresolved items,
 * and strict "Not mentioned. No quote." rendering on Missing cards.
 */
export function RequirementsScreen({
  items,
  originalText,
  texts,
  history,
  filter,
  onChangeFilter,
  onInspectEvidence,
  onAskQuestion,
  onEditWording,
  onReclassifySetByYou,
  onAddUserRequirement,
  onDismissItem,
  onRestoreItem,
  onOverrideRisk,
  onUndoLast,
  onStartNewAnalysis
}: RequirementsScreenProps) {
  const [focusFilter, setFocusFilter] = useState<FocusFilter>("all");
  const [decisionFilter, setDecisionFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState<string>("");

  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState<string>("");
  const [editNote, setEditNote] = useState<string>("");

  const [reclassifySource, setReclassifySource] = useState<Item | null>(null);
  const [reclassifyLabel, setReclassifyLabel] = useState<Label>("confirmed");
  const [reclassifyExclusion, setReclassifyExclusion] = useState<boolean>(false);
  const [reclassifyTitle, setReclassifyTitle] = useState<string>("");
  const [reclassifyReason, setReclassifyReason] = useState<string>("");
  const [reclassifyError, setReclassifyError] = useState<string | null>(null);

  const [addOpen, setAddOpen] = useState<boolean>(false);
  const [addDecision, setAddDecision] = useState<DecisionId>("FEATURES");
  const [addLabel, setAddLabel] = useState<Label>("confirmed");
  const [addExclusion, setAddExclusion] = useState<boolean>(false);
  const [addTitle, setAddTitle] = useState<string>("");
  const [addNote, setAddNote] = useState<string>("");
  const [addError, setAddError] = useState<string | null>(null);

  const activeItems = useMemo(() => items.filter((item) => !item.dismissed), [items]);
  const dismissedItems = useMemo(() => items.filter((item) => item.dismissed), [items]);

  const filterTabs: TabOption<RequirementsLabelFilter>[] = useMemo(
    () => [
      { id: "all", label: "All", count: activeItems.length },
      {
        id: "confirmed",
        label: "Confirmed",
        count: activeItems.filter((i) => i.label === "confirmed").length
      },
      {
        id: "unclear",
        label: "Unclear",
        count: activeItems.filter((i) => i.label === "unclear").length
      },
      {
        id: "missing",
        label: "Missing",
        count: activeItems.filter((i) => i.label === "missing").length
      }
    ],
    [activeItems]
  );

  const visibleItems = useMemo(() => {
    const pool = focusFilter === "dismissed" ? dismissedItems : activeItems;
    const needle = searchQuery.trim().toLowerCase();

    return pool.filter((item) => {
      if (filter !== "all" && item.label !== filter) {
        return false;
      }
      if (focusFilter === "exclusions" && !item.isExclusion) {
        return false;
      }
      if (focusFilter === "contradictions" && !isContradictionItem(item)) {
        return false;
      }
      if (focusFilter === "user_edit" && item.origin !== "user_edit") {
        return false;
      }
      if (decisionFilter !== "all" && item.decision !== decisionFilter) {
        return false;
      }
      if (needle.length > 0) {
        const hay = [
          item.title,
          item.decision,
          item.reason,
          item.note,
          item.label === "missing" ? "" : item.quote ?? ""
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(needle)) {
          return false;
        }
      }
      return true;
    });
  }, [activeItems, dismissedItems, filter, focusFilter, decisionFilter, searchQuery]);

  if (items.length === 0) {
    return (
      <EmptyState
        title="No requirements found yet"
        body="Nothing here yet. Paste a client message to start."
        action={
          <Button variant="primary" icon="plus" onClick={onStartNewAnalysis}>
            New Analysis
          </Button>
        }
      />
    );
  }

  function startInlineEdit(item: Item) {
    setFeedbackError(null);
    setEditingItemId(item.id);
    setEditTitle(item.title);
    setEditNote(item.note);
  }

  function submitInlineEdit(itemId: string) {
    const res = onEditWording({
      targetItemId: itemId,
      nextTitle: editTitle,
      nextNote: editNote
    });
    if (!res.ok) {
      setFeedbackError(res.message);
      return;
    }
    setFeedbackError(null);
    setEditingItemId(null);
    setAnnouncement(`Saved edit as Set by you (${res.changedItem.title}).`);
  }

  function openReclassify(item: Item) {
    setReclassifySource(item);
    setReclassifyLabel(item.label);
    setReclassifyExclusion(item.isExclusion);
    setReclassifyTitle(item.title);
    setReclassifyReason("");
    setReclassifyError(null);
  }

  function submitReclassify() {
    if (!reclassifySource) {
      return;
    }
    const res = onReclassifySetByYou({
      sourceItemId: reclassifySource.id,
      nextLabel: reclassifyLabel,
      nextIsExclusion: reclassifyExclusion,
      nextTitle: reclassifyTitle,
      reason: reclassifyReason
    });
    if (!res.ok) {
      setReclassifyError(res.message);
      return;
    }
    setReclassifySource(null);
    setReclassifyReason("");
    setReclassifyError(null);
    setAnnouncement(`Added Set by you update (${res.changedItem.title}).`);
  }

  function submitAddRequirement() {
    const res = onAddUserRequirement({
      decision: addDecision,
      label: addLabel,
      isExclusion: addExclusion,
      title: addTitle,
      note: addNote
    });
    if (!res.ok) {
      setAddError(res.message);
      return;
    }
    setAddOpen(false);
    setAddTitle("");
    setAddNote("");
    setAddExclusion(false);
    setAddError(null);
    setAnnouncement(`Added ${res.changedItem.title} (Set by you).`);
  }

  const hasNarrowFilters =
    filter !== "all" ||
    focusFilter !== "all" ||
    decisionFilter !== "all" ||
    searchQuery.trim().length > 0;

  return (
    <div className="br-screen-stack">
      <LiveRegion message={announcement} />

      <Card
        title="Requirements list"
        description="Filter by status, inspect quotes and language flags, or save inline edits as Set by you."
        headingId="req-list-heading"
        actions={
          <div className="br-start-actions">
            <Button
              variant="primary"
              size="sm"
              icon="plus"
              onClick={() => {
                setAddError(null);
                setAddOpen(true);
              }}
            >
              Add requirement
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon="undo"
              disabled={history.length === 0}
              disabledReason="No accepted or user edits to undo."
              onClick={onUndoLast}
            >
              Undo ({history.length})
            </Button>
          </div>
        }
      >
        <div className="br-screen-stack">
          <Tabs
            options={filterTabs}
            activeId={filter}
            onChange={(nextTab) => {
              onChangeFilter(nextTab);
              setAnnouncement(`Filtered requirements to ${nextTab}.`);
            }}
            ariaLabel="Filter requirements by label"
          />

          <div className="review-toolbar">
            <div className="br-search-input-wrap">
              <label htmlFor="req-search-input" className="sr-only">
                Search requirements
              </label>
              <Icon name="search" size={16} />
              <input
                id="req-search-input"
                type="search"
                className="br-text-input br-search-input"
                placeholder="Search title, quote, or decision..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="br-req-filter-selects">
              <Select
                id="req-focus-select"
                label="View focus"
                value={focusFilter}
                options={[
                  { value: "all", label: "Active items" },
                  { value: "exclusions", label: "Exclusions only" },
                  { value: "contradictions", label: "Contradictions only" },
                  { value: "user_edit", label: "Set by you only" },
                  { value: "dismissed", label: `Dismissed (${dismissedItems.length})` }
                ]}
                onChange={(v) => setFocusFilter(v as FocusFilter)}
              />

              <Select
                id="req-decision-select"
                label="Decision area"
                value={decisionFilter}
                options={[
                  { value: "all", label: "All decisions" },
                  ...DECISIONS.map((d) => ({ value: d, label: d }))
                ]}
                onChange={setDecisionFilter}
              />
            </div>
          </div>

          {feedbackError && <Notice tone="error" message={feedbackError} />}
        </div>
      </Card>

      {visibleItems.length === 0 ? (
        <EmptyState
          title="No matching requirements"
          body="No requirements match the current filters."
          action={
            hasNarrowFilters ? (
              <Button
                variant="secondary"
                onClick={() => {
                  onChangeFilter("all");
                  setFocusFilter("all");
                  setDecisionFilter("all");
                  setSearchQuery("");
                }}
              >
                Reset filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="br-req-cards-stack">
          {visibleItems.map((item) => {
            const isMissing = item.label === "missing";
            const isContradiction = isContradictionItem(item);
            const contradictionSides = isMissing
              ? []
              : extractContradictionQuotes(item, originalText, texts);
            const showDualQuotes =
              !isMissing && isContradiction && contradictionSides.length >= 2;
            const primarySpan = item.spans[0];
            const isEditing = editingItemId === item.id;

            return (
              <Card
                key={item.id}
                headingId={`req-title-${item.id}`}
                className={`br-req-card item-${item.label}`}
              >
                <div className="br-screen-stack">
                  <div className="item-top-row">
                    <div className="item-badges">
                      <StatusBadge status={item.label} />
                      <span className="decision-tag">{item.decision}</span>
                      {item.label !== "confirmed" && item.risk && (
                        <RiskBadge
                          level={item.risk.level}
                          setByUser={item.risk.setByUser}
                        />
                      )}
                      {item.isExclusion && <StatusBadge status="exclusion" />}
                      {isContradiction && (
                        <StatusBadge tone="risk-high" icon="warning">
                          Contradiction
                        </StatusBadge>
                      )}
                      {item.origin === "user_edit" && <StatusBadge status="set-by-you" />}
                      {item.dismissed && (
                        <StatusBadge tone="neutral" icon="slash">
                          Dismissed
                        </StatusBadge>
                      )}
                    </div>

                    <div className="item-actions">
                      {!item.dismissed && (
                        <Button
                          variant="ghost"
                          size="sm"
                          icon="edit"
                          onClick={() => startInlineEdit(item)}
                        >
                          Edit
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        size="sm"
                        icon="eye"
                        onClick={() => onInspectEvidence(item.id)}
                      >
                        Evidence
                      </Button>
                    </div>
                  </div>

                  {isEditing ? (
                    <form
                      className="br-inline-edit-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        submitInlineEdit(item.id);
                      }}
                    >
                      <Field id={`req-inline-title-${item.id}`} label="Requirement title" required>
                        {({ inputId, describedBy }) => (
                          <input
                            id={inputId}
                            type="text"
                            className="br-text-input"
                            value={editTitle}
                            aria-describedby={describedBy}
                            onChange={(e) => setEditTitle(e.target.value)}
                          />
                        )}
                      </Field>

                      <Field id={`req-inline-note-${item.id}`} label="Note (optional)">
                        {({ inputId, describedBy }) => (
                          <input
                            id={inputId}
                            type="text"
                            className="br-text-input"
                            value={editNote}
                            aria-describedby={describedBy}
                            onChange={(e) => setEditNote(e.target.value)}
                          />
                        )}
                      </Field>

                      <div className="item-actions">
                        <Button type="submit" variant="primary" size="sm">
                          Save edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setEditingItemId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <h3 id={`req-title-${item.id}`} className="item-title">
                        {item.title}
                      </h3>

                      {isMissing ? (
                        <p className="item-missing-note">Not mentioned. No quote.</p>
                      ) : showDualQuotes ? (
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
                      ) : item.origin === "user_edit" ? (
                        <p className="br-field-hint">Set by you (no client quote).</p>
                      ) : null}

                      {item.reason && <p className="item-reason">{item.reason}</p>}

                      {item.flags.length > 0 && (
                        <ul className="flag-list" aria-label="Language flags">
                          {item.flags.map((flag, idx) => (
                            <li
                              key={`${flag.type}-${flag.start}-${idx}`}
                              className="flag-chip"
                            >
                              <strong>{FLAG_DISPLAY_LABELS[flag.type]}:</strong>{" "}
                              {flag.note}
                            </li>
                          ))}
                        </ul>
                      )}

                      {item.note.trim().length > 0 && (
                        <p className="item-note">
                          <strong>Your note:</strong> {item.note}
                        </p>
                      )}

                      <div className="item-actions">
                        {item.label !== "confirmed" &&
                          item.risk !== null &&
                          onOverrideRisk &&
                          !item.dismissed && (
                            <Select
                              id={`req-risk-select-${item.id}`}
                              label="Change risk level"
                              value={item.risk.level}
                              options={[
                                { value: "high", label: RISK_LABELS.high },
                                { value: "medium", label: RISK_LABELS.medium },
                                { value: "low", label: RISK_LABELS.low }
                              ]}
                              onChange={(val) => onOverrideRisk(item.id, val as RiskLevel)}
                            />
                          )}
                        <Button
                          variant="secondary"
                          size="sm"
                          icon="shield"
                          onClick={() => openReclassify(item)}
                        >
                          Reclassify (Set by you)
                        </Button>
                        {item.label !== "confirmed" && onAskQuestion && !item.dismissed && (
                          <Button
                            variant="ghost"
                            size="sm"
                            icon="message"
                            onClick={() => onAskQuestion(item)}
                          >
                            Questions
                          </Button>
                        )}
                        {item.dismissed ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            icon="undo"
                            onClick={() => onRestoreItem(item.id)}
                          >
                            Restore
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onDismissItem(item.id)}
                          >
                            Dismiss
                          </Button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {history.length > 0 && (
        <Card
          title={`Change log (${history.length})`}
          description="Accepted client replies and Set by you edits recorded in reverse chronological order."
          headingId="req-history-heading"
        >
          <ul className="br-history-list">
            {[...history].reverse().map((entry) => (
              <li key={entry.seq} className="br-history-row">
                <div className="item-badges">
                  <StatusBadge tone="neutral">#{entry.seq}</StatusBadge>
                  <StatusBadge tone="accent">{formatHistoryKind(entry.kind)}</StatusBadge>
                </div>
                <span className="br-history-detail">
                  <strong>{entry.after.decision}</strong>: {entry.after.title}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Dialog
        open={Boolean(reclassifySource)}
        title="Reclassify requirement (Set by you)"
        onClose={() => setReclassifySource(null)}
        actions={
          <>
            <Button variant="ghost" onClick={() => setReclassifySource(null)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={submitReclassify}>
              Save reclassification
            </Button>
          </>
        }
      >
        {reclassifySource && (
          <div className="br-screen-stack">
            <p className="br-panel-copy">
              Creates a <strong>Set by you</strong> entry while keeping client item{" "}
              <strong>{reclassifySource.title}</strong> unchanged.
            </p>

            <Select
              id="reclassify-label-select"
              label="Status label"
              value={reclassifyLabel}
              options={[
                { value: "confirmed", label: "Confirmed" },
                { value: "unclear", label: "Unclear" },
                { value: "missing", label: "Missing" }
              ]}
              onChange={(val) => setReclassifyLabel(val as Label)}
            />

            <Field id="reclassify-title-input" label="Structured wording" required>
              {({ inputId, describedBy }) => (
                <input
                  id={inputId}
                  type="text"
                  className="br-text-input"
                  value={reclassifyTitle}
                  aria-describedby={describedBy}
                  onChange={(e) => setReclassifyTitle(e.target.value)}
                />
              )}
            </Field>

            <label className="br-checkbox-line">
              <input
                type="checkbox"
                checked={reclassifyExclusion}
                onChange={(e) => setReclassifyExclusion(e.target.checked)}
              />
              <span>Mark as explicit exclusion (not included)</span>
            </label>

            <Field
              id="reclassify-reason-input"
              label="Reason for reclassification"
              required
              error={reclassifyError}
            >
              {({ inputId, describedBy, invalid }) => (
                <input
                  id={inputId}
                  type="text"
                  className={`br-text-input ${invalid ? "is-invalid" : ""}`.trim()}
                  value={reclassifyReason}
                  placeholder="e.g. Confirmed in today's call."
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                  onChange={(e) => {
                    setReclassifyReason(e.target.value);
                    if (reclassifyError) {
                      setReclassifyError(null);
                    }
                  }}
                />
              )}
            </Field>
          </div>
        )}
      </Dialog>

      <Dialog
        open={addOpen}
        title="Add requirement (Set by you)"
        onClose={() => setAddOpen(false)}
        actions={
          <>
            <Button variant="ghost" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={submitAddRequirement}>
              Add requirement
            </Button>
          </>
        }
      >
        <div className="br-screen-stack">
          <Select
            id="add-req-decision"
            label="Decision area"
            value={addDecision}
            options={DECISIONS.map((d) => ({ value: d, label: d }))}
            onChange={(val) => setAddDecision(val as DecisionId)}
          />

          <Select
            id="add-req-label"
            label="Status label"
            value={addLabel}
            options={[
              { value: "confirmed", label: "Confirmed" },
              { value: "unclear", label: "Unclear" },
              { value: "missing", label: "Missing" }
            ]}
            onChange={(val) => setAddLabel(val as Label)}
          />

          <Field id="add-req-title" label="Requirement wording" required error={addError}>
            {({ inputId, describedBy, invalid }) => (
              <input
                id={inputId}
                type="text"
                className={`br-text-input ${invalid ? "is-invalid" : ""}`.trim()}
                value={addTitle}
                placeholder="e.g. Include privacy policy footer link"
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
                onChange={(e) => {
                  setAddTitle(e.target.value);
                  if (addError) {
                    setAddError(null);
                  }
                }}
              />
            )}
          </Field>

          <Field id="add-req-note" label="Note (optional)">
            {({ inputId, describedBy }) => (
              <input
                id={inputId}
                type="text"
                className="br-text-input"
                value={addNote}
                placeholder="Optional note on source or context"
                aria-describedby={describedBy}
                onChange={(e) => setAddNote(e.target.value)}
              />
            )}
          </Field>

          <label className="br-checkbox-line">
            <input
              type="checkbox"
              checked={addExclusion}
              onChange={(e) => setAddExclusion(e.target.checked)}
            />
            <span>Mark as explicit exclusion (not included)</span>
          </label>
        </div>
      </Dialog>
    </div>
  );
}
