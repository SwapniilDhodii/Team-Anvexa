import { buildChecklistText, type ChecklistDocument } from "../engine/brief";
import { CopyButton } from "./CopyButton";

interface ChecklistViewProps {
  checklist: ChecklistDocument;
  onToggleRow: (id: string) => void;
  onUpdateRowText: (id: string, nextText: string) => void;
}

export function ChecklistView({
  checklist,
  onToggleRow,
  onUpdateRowText
}: ChecklistViewProps) {
  const copyText = buildChecklistText(checklist);

  return (
    <section className="output-panel" aria-labelledby="checklist-heading">
      <div className="panel-header-row">
        <div>
          <h2 id="checklist-heading" className="panel-title">
            Deliverables checklist
          </h2>
          <p className="helper-note helper-note-tight">
            Checkboxes are created only for Confirmed deliverables and Confirmed features.
          </p>
        </div>
        <CopyButton text={copyText} label="Copy checklist" buttonId="copy-checklist-btn" />
      </div>

      {checklist.items.length === 0 ? (
        <p className="empty-note">No confirmed deliverables or features yet.</p>
      ) : (
        <ul className="checklist-items">
          {checklist.items.map((row) => (
            <li key={row.id} className="checklist-row">
              <input
                id={`chk-${row.id}`}
                type="checkbox"
                className="checklist-checkbox"
                checked={row.checked}
                onChange={() => onToggleRow(row.id)}
              />
              <label htmlFor={`chk-${row.id}`} className="sr-only">
                Mark {row.text} complete
              </label>
              <label htmlFor={`chk-text-${row.id}`} className="sr-only">
                Checklist item text for {row.text}
              </label>
              <input
                id={`chk-text-${row.id}`}
                type="text"
                className="text-input checklist-text-input"
                value={row.text}
                onChange={(e) => onUpdateRowText(row.id, e.target.value)}
              />
              <span className={`provenance-tag ${row.origin === "user_edit" ? "is-user" : ""}`}>
                {row.origin === "user_edit" ? "Set by you" : "From client request"}
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="checklist-subblock">
        <h3 className="group-heading">Not included (no checkbox)</h3>
        {checklist.notIncluded.length === 0 ? (
          <p className="empty-note">None stated.</p>
        ) : (
          <ul className="plain-list">
            {checklist.notIncluded.map((entry) => (
              <li key={entry.id}>{entry.text}</li>
            ))}
          </ul>
        )}
      </div>

      <div className="checklist-subblock">
        <h3 className="group-heading">To be confirmed</h3>
        <p className="empty-note">
          {checklist.toBeConfirmed.length > 0 ? checklist.toBeConfirmed.join(", ") : "None"}
        </p>
      </div>
    </section>
  );
}
