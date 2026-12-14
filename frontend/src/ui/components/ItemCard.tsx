import { useEffect, useRef, useState } from "react";
import { RISK_LABELS } from "../../data/riskRules";
import type { Item, RiskLevel, SourceTextEntry } from "../../engine/types";
import { RiskBadge } from "../../components/ui/RiskBadge";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { Button } from "../../components/ui/Button";
import { ProvenanceChip } from "./ProvenanceChip";
import { QuoteBlock } from "./QuoteBlock";
import {
  extractContradictionQuotes,
  formatSpanOffset,
  getLabelDisplay,
  getSingleQuoteHeading,
  isContradictionItem
} from "./itemDisplay";

interface ItemCardProps {
  item: Item;
  isSelected: boolean;
  originalText?: string;
  texts?: SourceTextEntry[];
  onSelect: (itemId: string) => void;
  onViewInOriginal?: (itemId: string) => void;
  onInspectEvidence?: (itemId: string) => void;
  onOpenQuestion?: (item: Item) => void;
  onUpdate: (updated: Item) => void;
  onDismiss: (itemId: string) => void;
  onOverrideRisk: (itemId: string, nextLevel: RiskLevel) => void;
  previewOnly?: boolean;
}

/**
 * Displays a single finding (`Confirmed`, `Unclear`, `Missing`, or `Exclusion`).
 * Enforces UI BRIEF v5 rules: Missing items show zero quote, contradictions show both quotes
 * side by side, and label/risk/provenance always pair SVG icons with explicit text.
 */
export function ItemCard({
  item,
  isSelected,
  originalText,
  texts,
  onSelect,
  onViewInOriginal,
  onInspectEvidence,
  onOpenQuestion,
  onUpdate,
  onDismiss,
  onOverrideRisk,
  previewOnly = false
}: ItemCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(item.title);
  const [draftNote, setDraftNote] = useState(item.note);
  const cardRef = useRef<HTMLElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const editButtonRef = useRef<HTMLButtonElement | null>(null);
  const wasEditingRef = useRef<boolean>(false);

  useEffect(() => {
    setDraftTitle(item.title);
    setDraftNote(item.note);
  }, [item.title, item.note]);

  useEffect(() => {
    if (isSelected && cardRef.current && typeof cardRef.current.scrollIntoView === "function") {
      const reduced =
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      cardRef.current.scrollIntoView({
        behavior: reduced ? "auto" : "smooth",
        block: "nearest"
      });
    }
  }, [isSelected]);

  useEffect(() => {
    if (isEditing) {
      wasEditingRef.current = true;
      titleInputRef.current?.focus();
    } else if (wasEditingRef.current) {
      wasEditingRef.current = false;
      editButtonRef.current?.focus();
    }
  }, [isEditing]);

  const labelMeta = getLabelDisplay(item.label);
  const hasRequestSpan = item.spans.some((span) => (span.textId ?? "request") === "request");
  const isMissing = item.label === "missing";
  const isContradiction = isContradictionItem(item);
  const contradictionSides = extractContradictionQuotes(item, originalText, texts);
  const showDualQuotes = !isMissing && isContradiction && contradictionSides.length >= 2;
  const primarySpan = item.spans[0];
  const isCompactMissing =
    isMissing &&
    !isEditing &&
    item.risk === null &&
    item.flags.length === 0 &&
    !item.followUp &&
    !item.aiNote &&
    item.note.trim().length === 0;

  function handleSave() {
    const cleanTitle = draftTitle.trim() || item.title;
    onUpdate({
      ...item,
      title: cleanTitle,
      note: draftNote.trim()
    });
    setIsEditing(false);
  }

  return (
    <article
      ref={cardRef}
      id={`finding-card-${item.id}`}
      className={`item-card item-${item.label} ${isCompactMissing ? "is-compact-row" : ""} ${
        isSelected ? "is-selected" : ""
      }`.trim()}
      aria-label={
        item.risk
          ? `${labelMeta.text} ${item.decision}, ${RISK_LABELS[item.risk.level]}: ${item.title}`
          : `${labelMeta.text} ${item.decision}: ${item.title}`
      }
    >
      <div className="item-top-row">
        <div className="item-badges">
          <StatusBadge tone={labelMeta.tone} icon={labelMeta.icon}>
            {labelMeta.text}
          </StatusBadge>
          <span className="decision-tag">{item.decision}</span>
          {item.risk && (
            <RiskBadge level={item.risk.level} setByUser={item.risk.setByUser} />
          )}
          {item.isExclusion && (
            <StatusBadge tone="exclusion" icon="slash">
              Exclusion
            </StatusBadge>
          )}
          {isContradiction && (
            <StatusBadge tone="risk-high" icon="warning">
              Contradiction
            </StatusBadge>
          )}
        </div>
        <div className="item-meta-tags">
          <ProvenanceChip kind={item.source} />
          <ProvenanceChip kind={item.origin} />
        </div>
      </div>

      <div className="item-main">
        {!previewOnly && hasRequestSpan ? (
          <button
            type="button"
            className="item-title-btn"
            onClick={() => onSelect(item.id)}
            aria-pressed={isSelected}
          >
            {item.title}
          </button>
        ) : (
          <h3 className="item-title">{item.title}</h3>
        )}

        {showDualQuotes && (
          <div
            className="br-contradiction-pair"
            role="group"
            aria-label="Conflicting statements side by side"
          >
            {contradictionSides.map((side) => (
              <QuoteBlock
                key={side.label}
                label={side.label}
                quote={side.quote}
                meta={side.offsetLabel}
              />
            ))}
          </div>
        )}

        {!isMissing && !showDualQuotes && item.quote !== null && (
          <QuoteBlock
            label={getSingleQuoteHeading(item)}
            quote={item.quote}
            meta={primarySpan ? formatSpanOffset(primarySpan) : null}
          />
        )}

        {isMissing && (
          <p className="item-missing-note">
            {item.reason || "Not mentioned in the request."}
          </p>
        )}

        {!isMissing && <p className="item-reason">{item.reason}</p>}

        {item.flags.length > 0 && (
          <ul className="flag-list" aria-label="Detected caution flags">
            {item.flags.map((flag, idx) => (
              <li key={`${flag.type}-${flag.start}-${idx}`} className="flag-chip">
                <strong>{flag.type}:</strong> {flag.note}
              </li>
            ))}
          </ul>
        )}

        {item.followUp && (
          <p className="item-followup">
            <strong>Follow-up:</strong> {item.followUp}
          </p>
        )}

        {item.aiNote && (
          <p className="item-ai-note">
            <strong>AI note (not evidence):</strong> {item.aiNote}
          </p>
        )}

        {item.origin === "user_edit" && item.label === "confirmed" && (
          <p className="user-confirm-note">
            Marked as confirmed by you (not solely from the client&apos;s original wording).
          </p>
        )}

        {item.note.trim().length > 0 && (
          <p className="item-note">
            <strong>Your note:</strong> {item.note}
          </p>
        )}

        {item.risk && (
          <div className={`item-risk-box item-risk-${item.risk.level}`}>
            <p className="item-risk-heading">Guess risk reason</p>
            <ul
              className="risk-reasons-list"
              aria-label={`Guess risk reasons for ${item.title}`}
            >
              {item.risk.reasons.map((reason) => (
                <li key={reason.code}>{reason.text}</li>
              ))}
            </ul>
            {!previewOnly && (
              <div className="risk-override-row">
                <label htmlFor={`risk-select-${item.id}`} className="risk-override-label">
                  Change risk level
                </label>
                <select
                  id={`risk-select-${item.id}`}
                  className="br-select risk-select"
                  value={item.risk.level}
                  onChange={(e) => onOverrideRisk(item.id, e.target.value as RiskLevel)}
                >
                  <option value="high">{RISK_LABELS.high}</option>
                  <option value="medium">{RISK_LABELS.medium}</option>
                  <option value="low">{RISK_LABELS.low}</option>
                </select>
              </div>
            )}
          </div>
        )}
      </div>

      {previewOnly ? null : isEditing ? (
        <form
          className="item-edit-form"
          onSubmit={(e) => {
            e.preventDefault();
            handleSave();
          }}
        >
          <div className="br-field">
            <label htmlFor={`edit-title-${item.id}`} className="br-field-label">
              Structured wording
            </label>
            <input
              ref={titleInputRef}
              id={`edit-title-${item.id}`}
              type="text"
              className="br-text-input"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
            />
          </div>

          <div className="br-field">
            <label htmlFor={`edit-note-${item.id}`} className="br-field-label">
              Note
            </label>
            <input
              id={`edit-note-${item.id}`}
              type="text"
              className="br-text-input"
              value={draftNote}
              onChange={(e) => setDraftNote(e.target.value)}
              placeholder="Optional note for this point"
            />
          </div>

          <p className="br-field-hint">
            Original client items remain unchanged. To change classification, use Set by you with a reason in Requirement review.
          </p>

          <div className="item-actions">
            <Button type="submit" variant="primary" size="sm">
              Save edit
            </Button>
            <Button
              variant="quiet"
              size="sm"
              onClick={() => {
                setDraftTitle(item.title);
                setDraftNote(item.note);
                setIsEditing(false);
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="item-actions">
          {hasRequestSpan && (
            <Button
              variant="quiet"
              size="sm"
              icon="eye"
              onClick={() => (onViewInOriginal ?? onSelect)(item.id)}
              aria-label={`View ${item.title} in original message`}
            >
              View in original
            </Button>
          )}
          {onInspectEvidence && (
            <Button
              variant="quiet"
              size="sm"
              icon="fileText"
              onClick={() => onInspectEvidence(item.id)}
              aria-pressed={isSelected}
            >
              Evidence details
            </Button>
          )}
          <Button
            ref={editButtonRef}
            variant="secondary"
            size="sm"
            onClick={() => setIsEditing(true)}
            aria-label={`Edit value for ${item.title}`}
          >
            Edit value
          </Button>
          {(item.label === "unclear" || item.label === "missing") && onOpenQuestion && (
            <Button
              variant="quiet"
              size="sm"
              icon="message"
              onClick={() => onOpenQuestion(item)}
            >
              Open question
            </Button>
          )}
          <Button
            variant="quiet"
            size="sm"
            onClick={() => onDismiss(item.id)}
            aria-label={`Dismiss ${item.title}`}
          >
            Dismiss
          </Button>
        </div>
      )}
    </article>
  );
}
