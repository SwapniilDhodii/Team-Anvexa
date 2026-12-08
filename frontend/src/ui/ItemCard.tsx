import { useEffect, useRef, useState } from "react";
import type { Item, Label } from "../engine/types";

interface ItemCardProps {
  item: Item;
  isSelected: boolean;
  onSelect: (itemId: string) => void;
  onUpdate: (updated: Item) => void;
  onDismiss: (itemId: string) => void;
}

function getLabelDisplay(label: Label): { symbol: string; text: string } {
  switch (label) {
    case "confirmed":
      return { symbol: "✓", text: "Confirmed" };
    case "unclear":
      return { symbol: "?", text: "Unclear" };
    case "missing":
      return { symbol: "○", text: "Missing" };
  }
}

export function ItemCard({
  item,
  isSelected,
  onSelect,
  onUpdate,
  onDismiss
}: ItemCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(item.title);
  const [draftLabel, setDraftLabel] = useState<Label>(item.label);
  const [draftNote, setDraftNote] = useState(item.note);
  const cardRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setDraftTitle(item.title);
    setDraftLabel(item.label);
    setDraftNote(item.note);
  }, [item.title, item.label, item.note]);

  useEffect(() => {
    if (isSelected && cardRef.current) {
      cardRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [isSelected]);

  const badge = getLabelDisplay(item.label);
  const provenanceText = item.origin === "user_edit" ? "Set by you" : "From client request";
  const sourceText =
    item.source === "ai" ? "Found by AI, verified by rules" : "Found by rules";
  const isCompactMissing =
    item.label === "missing" &&
    !isEditing &&
    item.quote === null &&
    item.flags.length === 0 &&
    !item.followUp &&
    !item.aiNote &&
    item.note.trim().length === 0;

  function handleSave() {
    const cleanTitle = draftTitle.trim() || item.title;
    onUpdate({
      ...item,
      title: cleanTitle,
      label: draftLabel,
      note: draftNote.trim(),
      origin: "user_edit"
    });
    setIsEditing(false);
  }

  return (
    <article
      ref={cardRef}
      className={`item-card item-${item.label} ${isCompactMissing ? "is-compact-row" : ""} ${isSelected ? "is-selected" : ""}`}
      aria-label={`${badge.text} ${item.decision}: ${item.title}`}
    >
      <div className="item-top-row">
        <div className="item-badges">
          <span className={`badge badge-${item.label}`}>
            {badge.symbol} {badge.text}
          </span>
          <span className="decision-tag">{item.decision}</span>
          {item.isExclusion && <span className="exclusion-tag">Excluded</span>}
        </div>
        <div className="item-meta-tags">
          <span className={`source-tag ${item.source === "ai" ? "is-ai" : ""}`}>
            {sourceText}
          </span>
          <span className={`provenance-tag ${item.origin === "user_edit" ? "is-user" : ""}`}>
            {provenanceText}
          </span>
        </div>
      </div>

      <div className="item-main">
        {item.spans.length > 0 ? (
          <button
            type="button"
            className="item-title-btn"
            onClick={() => onSelect(item.id)}
            aria-pressed={isSelected}
          >
            {item.title}
          </button>
        ) : (
          <h4 className="item-title">{item.title}</h4>
        )}

        {item.quote !== null && (
          <p className="item-quote">
            <span className="quote-label">Quote:</span> “{item.quote}”
          </p>
        )}

        <p className="item-reason">{item.reason}</p>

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
            Marked as confirmed by you (not solely from the client's original wording).
          </p>
        )}

        {item.note.trim().length > 0 && (
          <p className="item-note">
            <strong>Your note:</strong> {item.note}
          </p>
        )}
      </div>

      {isEditing ? (
        <form
          className="item-edit-form"
          onSubmit={(e) => {
            e.preventDefault();
            handleSave();
          }}
        >
          <div className="edit-grid">
            <div className="edit-field">
              <label htmlFor={`edit-title-${item.id}`} className="small-label">
                Value
              </label>
              <input
                id={`edit-title-${item.id}`}
                type="text"
                className="text-input"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
              />
            </div>

            <div className="edit-field">
              <label htmlFor={`edit-label-${item.id}`} className="small-label">
                Label
              </label>
              <select
                id={`edit-label-${item.id}`}
                className="select-input"
                value={draftLabel}
                onChange={(e) => setDraftLabel(e.target.value as Label)}
              >
                <option value="confirmed">Confirmed</option>
                <option value="unclear">Unclear</option>
                <option value="missing">Missing</option>
              </select>
            </div>
          </div>

          <div className="edit-field">
            <label htmlFor={`edit-note-${item.id}`} className="small-label">
              Note
            </label>
            <input
              id={`edit-note-${item.id}`}
              type="text"
              className="text-input"
              value={draftNote}
              onChange={(e) => setDraftNote(e.target.value)}
              placeholder="Optional note for this point"
            />
          </div>

          <div className="item-actions">
            <button type="submit" className="btn btn-primary btn-sm">
              Save edit
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setDraftTitle(item.title);
                setDraftLabel(item.label);
                setDraftNote(item.note);
                setIsEditing(false);
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="item-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setIsEditing(true)}
            aria-label={`Edit value for ${item.title}`}
          >
            Edit value
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => onDismiss(item.id)}
            aria-label={`Dismiss ${item.title}`}
          >
            Dismiss
          </button>
        </div>
      )}
    </article>
  );
}
