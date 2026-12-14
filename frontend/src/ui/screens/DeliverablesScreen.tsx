import { useState } from "react";
import type { ChecklistDocument, ChecklistItem } from "../../engine/brief";
import { CopyButton } from "../../components/ui/CopyButton";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Dialog } from "../../components/ui/Dialog";
import { EmptyState } from "../../components/ui/EmptyState";
import { ProvenanceChip } from "../components/ProvenanceChip";
import {
  buildExtendedChecklistText,
  type CustomDeliverableItem
} from "./workspaceDocState";

interface DeliverablesScreenProps {
  checklist: ChecklistDocument;
  customItems?: CustomDeliverableItem[];
  onToggleRow: (id: string) => void;
  onUpdateRowText: (id: string, nextText: string) => void;
  onAddCustomDeliverable?: (text: string) => void;
  onToggleCustomDeliverable?: (id: string) => void;
  onDeleteCustomDeliverable?: (id: string) => void;
  onViewEvidence?: (itemId: string) => void;
}

/**
 * `S-Deliverables` (`Section 6`): Memory-only interactive checklist of Confirmed deliverables
 * and features (`N of M ticked` count with zero percentages), custom user additions (`Set by you`),
 * `Not included` exclusions rendered without checkboxes, and `To be confirmed` decisions.
 */
export function DeliverablesScreen({
  checklist,
  customItems = [],
  onToggleRow,
  onUpdateRowText,
  onAddCustomDeliverable,
  onToggleCustomDeliverable,
  onDeleteCustomDeliverable,
  onViewEvidence
}: DeliverablesScreenProps) {
  const [newLabel, setNewLabel] = useState<string>("");
  const [addError, setAddError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CustomDeliverableItem | null>(null);

  const totalCount = checklist.items.length + customItems.length;
  const tickedCount =
    checklist.items.filter((row) => row.checked).length +
    customItems.filter((row) => row.checked).length;

  const coreDeliverables = checklist.items.filter((i) => i.decision === "DELIVERABLE");
  const confirmedFeatures = checklist.items.filter((i) => i.decision !== "DELIVERABLE");
  const copyText = buildExtendedChecklistText(checklist, customItems);

  function handleAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    const clean = newLabel.trim();
    if (!clean) {
      setAddError("Custom deliverable label cannot be empty.");
      return;
    }
    onAddCustomDeliverable?.(clean);
    setNewLabel("");
    setAddError(null);
  }

  function renderChecklistRows(groupTitle: string, rows: ChecklistItem[]) {
    if (rows.length === 0) {
      return null;
    }
    return (
      <div className="br-deliverables-group">
        <h3 className="group-heading">{groupTitle}</h3>
        <ul className="checklist-items">
          {rows.map((row) => (
            <li key={row.id} className="checklist-row">
              <label htmlFor={`chk-${row.id}`} className="checklist-check-target">
                <input
                  id={`chk-${row.id}`}
                  type="checkbox"
                  className="checklist-checkbox"
                  checked={row.checked}
                  onChange={() => onToggleRow(row.id)}
                />
                <span className="sr-only">Mark {row.text} complete</span>
              </label>

              <label htmlFor={`chk-text-${row.id}`} className="sr-only">
                Checklist item text for {row.text}
              </label>
              <input
                id={`chk-text-${row.id}`}
                type="text"
                className="br-text-input checklist-text-input"
                value={row.text}
                onChange={(e) => onUpdateRowText(row.id, e.target.value)}
              />

              <ProvenanceChip kind={row.origin} />

              {onViewEvidence && (
                <Button
                  variant="quiet"
                  size="sm"
                  icon="eye"
                  onClick={() => onViewEvidence(row.id)}
                >
                  View evidence
                </Button>
              )}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className="br-screen-stack">
      <div className="br-checklist-two-col">
        <Card
          title="Deliverables checklist"
          description="Built from Confirmed deliverables and features only. Ticks exist in browser memory only."
          headingId="checklist-heading"
          actions={
            <div className="br-start-actions">
              <StatusBadge tone="neutral" icon="listChecks">
                {tickedCount} of {totalCount} ticked
              </StatusBadge>
              <CopyButton text={copyText} label="Copy checklist" buttonId="copy-checklist-btn" />
            </div>
          }
        >
          {totalCount > 0 && (
            <div className="br-checklist-progress-wrap">
              <div className="item-top-row">
                <span className="br-field-label">Progress</span>
                <span className="br-field-hint">
                  {tickedCount} of {totalCount} ticked
                </span>
              </div>
              <progress
                className="br-checklist-progress-bar"
                max={totalCount}
                value={tickedCount}
                aria-label={`${tickedCount} of ${totalCount} deliverables ticked`}
              />
            </div>
          )}

          {onAddCustomDeliverable && (
            <form className="br-add-deliverable-form" onSubmit={handleAddSubmit}>
              <div className="br-field br-add-deliverable-input">
                <label htmlFor="custom-deliverable-input" className="br-field-label">
                  Add custom deliverable (Set by you)
                </label>
                <input
                  id="custom-deliverable-input"
                  type="text"
                  className="br-text-input"
                  value={newLabel}
                  placeholder="e.g. Cookie policy page"
                  onChange={(e) => {
                    setNewLabel(e.target.value);
                    if (addError) {
                      setAddError(null);
                    }
                  }}
                />
                {addError && (
                  <p className="br-field-error" role="alert">
                    {addError}
                  </p>
                )}
              </div>
              <Button type="submit" variant="secondary" icon="plus">
                Add deliverable
              </Button>
            </form>
          )}

          {totalCount === 0 ? (
            <EmptyState
              title="No confirmed deliverables or features to tick yet"
              body="Only items confirmed by client evidence or added manually appear with checkboxes."
            />
          ) : (
            <div className="br-screen-stack">
              {renderChecklistRows("Core deliverables", coreDeliverables)}
              {renderChecklistRows("Confirmed features", confirmedFeatures)}

              {customItems.length > 0 && (
                <div className="br-deliverables-group">
                  <h3 className="group-heading">Custom deliverables (Set by you)</h3>
                  <ul className="checklist-items">
                    {customItems.map((row) => (
                      <li key={row.id} className="checklist-row">
                        <label htmlFor={`chk-${row.id}`} className="checklist-check-target">
                          <input
                            id={`chk-${row.id}`}
                            type="checkbox"
                            className="checklist-checkbox"
                            checked={row.checked}
                            onChange={() => onToggleCustomDeliverable?.(row.id)}
                          />
                          <span className="sr-only">Mark {row.text} complete</span>
                        </label>
                        <span className="checklist-text-input">{row.text}</span>
                        <ProvenanceChip kind="user_edit" />
                        {onDeleteCustomDeliverable && (
                          <Button
                            variant="danger"
                            size="sm"
                            icon="trash"
                            aria-label={`Delete custom deliverable ${row.text}`}
                            onClick={() => setDeleteTarget(row)}
                          >
                            Delete
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </Card>

        <aside className="br-checklist-summary-card" aria-label="Checklist counts summary">
          <div>
            <h2 className="panel-title">Checklist summary</h2>
            <p className="br-field-hint">Counts update as you tick confirmed items.</p>
          </div>
          <div className="br-dash-stat-card">
            <span className="br-overview-numeral">{tickedCount}</span>
            <span className="br-field-hint">of {totalCount} ticked</span>
          </div>
          <div className="br-screen-stack">
            <span className="br-field-hint">
              Explicit exclusions: {checklist.notIncluded.length}
            </span>
            <span className="br-field-hint">
              Still To be confirmed: {checklist.toBeConfirmed.length}
            </span>
          </div>
        </aside>
      </div>

      <div className="br-info-grid">
        <Card ariaLabel="Excluded items (not included)">
          <div className="br-screen-stack">
            <h3 className="group-heading">Not included (no checkbox)</h3>
            {checklist.notIncluded.length === 0 ? (
              <p className="empty-note">None stated.</p>
            ) : (
              <ul className="checklist-items">
                {checklist.notIncluded.map((entry) => (
                  <li key={entry.id} className="checklist-row">
                    <StatusBadge tone="exclusion" icon="slash">
                      Exclusion
                    </StatusBadge>
                    <span className="checklist-text-input">{entry.text}</span>
                    <ProvenanceChip kind={entry.origin} />
                    {onViewEvidence && (
                      <Button
                        variant="quiet"
                        size="sm"
                        icon="eye"
                        onClick={() => onViewEvidence(entry.id)}
                      >
                        View evidence
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>

        <Card ariaLabel="Unresolved decisions to confirm">
          <div className="br-screen-stack">
            <h3 className="group-heading">To be confirmed</h3>
            <p className="empty-note">
              {checklist.toBeConfirmed.length > 0
                ? checklist.toBeConfirmed.join(", ")
                : "None"}
            </p>
          </div>
        </Card>
      </div>

      <Dialog
        open={deleteTarget !== null}
        title="Delete custom deliverable?"
        onClose={() => setDeleteTarget(null)}
        actions={
          <>
            <Button variant="quiet" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              icon="trash"
              onClick={() => {
                if (deleteTarget) {
                  onDeleteCustomDeliverable?.(deleteTarget.id);
                }
                setDeleteTarget(null);
              }}
            >
              Confirm delete
            </Button>
          </>
        }
      >
        <p className="br-panel-copy">
          Delete custom deliverable &ldquo;{deleteTarget?.text}&rdquo; from this session checklist?
        </p>
      </Dialog>
    </div>
  );
}
