import type { BriefDocument } from "../engine/brief";
import { CopyButton } from "./CopyButton";

interface BriefEditorProps {
  briefDoc: BriefDocument;
  briefText: string;
  hasCustomEdit: boolean;
  onChangeBriefText: (nextText: string) => void;
  onResetBriefText: () => void;
}

export function BriefEditor({
  briefDoc,
  briefText,
  hasCustomEdit,
  onChangeBriefText,
  onResetBriefText
}: BriefEditorProps) {
  const anyUserEditField = briefDoc.fields.some((f) => f.hasUserEdit) || hasCustomEdit;

  return (
    <section className="output-panel" aria-labelledby="brief-heading">
      <div className="panel-header-row">
        <div>
          <h2 id="brief-heading" className="panel-title">
            Editable draft brief
          </h2>
          <p className="helper-note helper-note-tight">
            Built from Confirmed items only. Unresolved fields say “To be confirmed”.
          </p>
        </div>

        <div className="output-actions">
          {anyUserEditField && <span className="provenance-tag is-user">Set by you</span>}
          {hasCustomEdit && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={onResetBriefText}>
              Reset to confirmed items
            </button>
          )}
          <CopyButton text={briefText} label="Copy brief" buttonId="copy-brief-btn" />
        </div>
      </div>

      <div className="brief-chips-strip" aria-label="Brief field status overview">
        {briefDoc.fields.map((field) => (
          <span
            key={field.key}
            className={`brief-status-chip ${field.confirmed ? "is-confirmed" : "is-pending"}`}
          >
            <strong>{field.label}:</strong>{" "}
            <span>{field.confirmed ? field.value : "To be confirmed"}</span>
          </span>
        ))}
      </div>

      <div className="editor-field">
        <label htmlFor="brief-textarea" className="sr-only">
          Draft brief text
        </label>
        <textarea
          id="brief-textarea"
          className="output-textarea"
          rows={15}
          value={briefText}
          onChange={(e) => onChangeBriefText(e.target.value)}
        />
      </div>
    </section>
  );
}
