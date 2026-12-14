import { useState } from "react";
import type { BriefDocument } from "../../engine/brief";
import { CopyButton } from "../../components/ui/CopyButton";
import { Icon } from "../../components/ui/Icon";
import { Notice } from "../../components/ui/Notice";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Dialog } from "../../components/ui/Dialog";
import { ProvenanceChip } from "../components/ProvenanceChip";
import { SegmentedControl } from "../components/SegmentedControl";
import {
  compileSectionsToBriefText,
  moveListItem,
  type BriefSectionItem
} from "./workspaceDocState";

interface BriefScreenProps {
  briefDoc: BriefDocument;
  sections: BriefSectionItem[];
  onChangeSections: (nextSections: BriefSectionItem[]) => void;
  onResetAllSections: () => void;
  onAnnounce: (message: string) => void;
}

/**
 * `S-Brief` (`Section 6`): Sectioned editable draft brief built strictly from Confirmed items
 * (unresolved decision fields always render verbatim as `"To be confirmed"`), supporting Edit vs
 * Preview mode, per-section edits, confirmation-backed reset, custom sections, keyboard-only
 * Up/Down reordering, and plain-text copy.
 */
export function BriefScreen({
  briefDoc,
  sections,
  onChangeSections,
  onResetAllSections,
  onAnnounce
}: BriefScreenProps) {
  const [viewMode, setViewMode] = useState<"edit" | "preview">("edit");
  const [addOpen, setAddOpen] = useState<boolean>(false);
  const [customHeading, setCustomHeading] = useState<string>("");
  const [customBody, setCustomBody] = useState<string>("");
  const [addError, setAddError] = useState<string | null>(null);

  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetAllOpen, setResetAllOpen] = useState<boolean>(false);
  const [removeTargetId, setRemoveTargetId] = useState<string | null>(null);

  const compiledText = compileSectionsToBriefText(briefDoc, sections);
  const hasAnyEditsOrCustom = sections.some(
    (s) => s.customValue !== null || s.isCustom
  );

  function getSummaryFieldValue(sectionId: string, fallbackDecision: string): string {
    const matchedSection = sections.find((s) => s.id === sectionId);
    if (matchedSection) {
      return matchedSection.customValue ?? matchedSection.generatedValue;
    }
    const matchedDocField = briefDoc.fields.find((f) => f.decision === fallbackDecision);
    return matchedDocField?.value ?? "To be confirmed";
  }

  const timelineSummary = getSummaryFieldValue("field:launchDate", "DEADLINE");
  const budgetSummary = getSummaryFieldValue("field:budget", "BUDGET");
  const styleSummary = getSummaryFieldValue("field:visualStyle", "STYLE");
  const confirmedFieldsCount = briefDoc.fields.filter((f) => f.confirmed).length;

  function updateSectionText(id: string, nextValue: string) {
    const next = sections.map((section) =>
      section.id === id
        ? {
            ...section,
            customValue: nextValue,
            provenance: "user_edit" as const
          }
        : section
    );
    onChangeSections(next);
  }

  function confirmResetSingleSection() {
    if (!resetTargetId) {
      return;
    }
    const target = sections.find((s) => s.id === resetTargetId);
    const next = sections.map((section) =>
      section.id === resetTargetId
        ? {
            ...section,
            customValue: null,
            provenance: section.confirmed ? ("client_request" as const) : ("to_be_confirmed" as const)
          }
        : section
    );
    onChangeSections(next);
    setResetTargetId(null);
    if (target) {
      onAnnounce(`Reset "${target.label}" section to generated wording.`);
    }
  }

  function confirmRemoveCustomSection() {
    if (!removeTargetId) {
      return;
    }
    const target = sections.find((s) => s.id === removeTargetId);
    onChangeSections(sections.filter((s) => s.id !== removeTargetId));
    setRemoveTargetId(null);
    if (target) {
      onAnnounce(`Removed custom section "${target.label}".`);
    }
  }

  function handleMoveSection(index: number, delta: -1 | 1) {
    const next = moveListItem(sections, index, delta);
    onChangeSections(next);
    onAnnounce(
      `Moved "${sections[index].label}" ${delta === -1 ? "up" : "down"}.`
    );
  }

  function handleAddCustomSection() {
    const cleanHeading = customHeading.trim();
    if (!cleanHeading) {
      setAddError("Section heading cannot be empty.");
      return;
    }
    const cleanBody = customBody.trim() || "To be confirmed";
    const newSection: BriefSectionItem = {
      id: `custom:${sections.length + 1}-${cleanHeading.toLowerCase().replace(/\W+/g, "-")}`,
      label: cleanHeading,
      generatedValue: cleanBody,
      customValue: cleanBody,
      confirmed: true,
      isCustom: true,
      provenance: "user_edit"
    };
    onChangeSections([...sections, newSection]);
    setCustomHeading("");
    setCustomBody("");
    setAddError(null);
    setAddOpen(false);
    onAnnounce(`Added custom brief section "${cleanHeading}" (Set by you).`);
  }

  return (
    <div className="br-screen-stack">
      <div className="br-brief-two-col">
        <Card
          title="Working draft brief"
          description='Built from Confirmed items only. Every unresolved decision remains "To be confirmed".'
          headingId="brief-heading"
          actions={
            <div className="br-start-actions">
              <SegmentedControl
                ariaLabel="Brief display mode"
                options={[
                  { id: "edit", label: "Edit" },
                  { id: "preview", label: "Preview" }
                ]}
                activeId={viewMode}
                onChange={(id) => setViewMode(id as "edit" | "preview")}
              />
              <Button
                variant="secondary"
                size="sm"
                icon="plus"
                onClick={() => {
                  setAddError(null);
                  setAddOpen(true);
                }}
              >
                Add custom section
              </Button>
              {hasAnyEditsOrCustom && (
                <Button
                  variant="quiet"
                  size="sm"
                  icon="undo"
                  onClick={() => setResetAllOpen(true)}
                >
                  Reset to generated
                </Button>
              )}
              <CopyButton text={compiledText} label="Copy whole brief" buttonId="copy-brief-btn" />
            </div>
          }
        >
          <Notice tone="info" message={`${briefDoc.header} — ${briefDoc.sourceLine}`} />

          {viewMode === "preview" ? (
            <div className="br-brief-preview-paper" aria-label="Brief formatted preview">
              <p className="br-brief-preview-meta">{briefDoc.header}</p>
              <p className="br-field-hint">{briefDoc.sourceLine}</p>

              <dl className="br-brief-preview-list">
                {sections.map((section) => {
                  const value = section.customValue ?? section.generatedValue;
                  const chipKind =
                    section.customValue !== null || section.isCustom
                      ? "user_edit"
                      : section.provenance;

                  return (
                    <div key={section.id} className="br-brief-preview-row">
                      <dt className="br-brief-preview-term">
                        <span>{section.label}</span>
                        <ProvenanceChip kind={chipKind} />
                      </dt>
                      <dd className="br-brief-preview-val">{value}</dd>
                    </div>
                  );
                })}
              </dl>
            </div>
          ) : (
            <div className="br-brief-sections">
              {sections.map((section, index) => {
                const activeText = section.customValue ?? section.generatedValue;
                const isEdited = section.customValue !== null;
                const chipKind =
                  isEdited || section.isCustom ? "user_edit" : section.provenance;
                const rows = activeText.includes("\n")
                  ? Math.min(6, Math.max(2, activeText.split("\n").length))
                  : 2;

                return (
                  <div key={section.id} className="br-brief-section-card">
                    <div className="item-top-row">
                      <div className="item-badges">
                        <label htmlFor={`brief-sec-${section.id}`} className="br-field-label">
                          {section.label}
                        </label>
                        <ProvenanceChip kind={chipKind} />
                      </div>

                      <div className="item-actions">
                        <Button
                          variant="quiet"
                          size="sm"
                          disabled={index === 0}
                          aria-label={`Move ${section.label} up`}
                          onClick={() => handleMoveSection(index, -1)}
                        >
                          Move up
                        </Button>
                        <Button
                          variant="quiet"
                          size="sm"
                          disabled={index === sections.length - 1}
                          aria-label={`Move ${section.label} down`}
                          onClick={() => handleMoveSection(index, 1)}
                        >
                          Move down
                        </Button>
                        {!section.isCustom && isEdited && (
                          <Button
                            variant="quiet"
                            size="sm"
                            icon="undo"
                            onClick={() => setResetTargetId(section.id)}
                          >
                            Reset section
                          </Button>
                        )}
                        {section.isCustom && (
                          <Button
                            variant="danger"
                            size="sm"
                            icon="trash"
                            onClick={() => setRemoveTargetId(section.id)}
                          >
                            Remove section
                          </Button>
                        )}
                        <CopyButton
                          text={`${section.label}:\n${activeText}`}
                          label="Copy section"
                        />
                      </div>
                    </div>

                    <textarea
                      id={`brief-sec-${section.id}`}
                      rows={rows}
                      className="br-textarea br-brief-section-textarea"
                      value={activeText}
                      onChange={(e) => updateSectionText(section.id, e.target.value)}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <aside className="br-quick-summary-card" aria-label="Quick summary">
          <div>
            <h2 className="panel-title">Quick summary</h2>
            <p className="br-field-hint">
              Confirmed key decisions ({confirmedFieldsCount} confirmed fields overall). Unresolved items stay To be confirmed.
            </p>
          </div>

          <ul className="br-quick-summary-list">
            <li className="br-quick-summary-item">
              <Icon name="calendar" size={18} className="br-quick-summary-icon" />
              <div className="br-overview-row-main">
                <strong className="br-overview-item-title">Timeline</strong>
                <span className="br-field-hint">{timelineSummary}</span>
              </div>
            </li>
            <li className="br-quick-summary-item">
              <Icon name="clock" size={18} className="br-quick-summary-icon" />
              <div className="br-overview-row-main">
                <strong className="br-overview-item-title">Budget</strong>
                <span className="br-field-hint">{budgetSummary}</span>
              </div>
            </li>
            <li className="br-quick-summary-item">
              <Icon name="fileText" size={18} className="br-quick-summary-icon" />
              <div className="br-overview-row-main">
                <strong className="br-overview-item-title">Style</strong>
                <span className="br-field-hint">{styleSummary}</span>
              </div>
            </li>
          </ul>
        </aside>
      </div>

      <Dialog
        open={addOpen}
        title="Add custom brief section (Set by you)"
        onClose={() => setAddOpen(false)}
        actions={
          <>
            <Button variant="quiet" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleAddCustomSection}>
              Add section
            </Button>
          </>
        }
      >
        <div className="br-screen-stack">
          <div className="br-field">
            <label htmlFor="custom-brief-heading" className="br-field-label">
              Section heading (required)
            </label>
            <input
              id="custom-brief-heading"
              type="text"
              className="br-text-input"
              value={customHeading}
              placeholder="e.g. Accessibility notes"
              onChange={(e) => {
                setCustomHeading(e.target.value);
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

          <div className="br-field">
            <label htmlFor="custom-brief-body" className="br-field-label">
              Section text
            </label>
            <textarea
              id="custom-brief-body"
              rows={4}
              className="br-textarea"
              value={customBody}
              placeholder="Enter custom section wording (Set by you)"
              onChange={(e) => setCustomBody(e.target.value)}
            />
          </div>
        </div>
      </Dialog>

      <Dialog
        open={resetTargetId !== null}
        title="Reset section to generated wording?"
        onClose={() => setResetTargetId(null)}
        actions={
          <>
            <Button variant="quiet" onClick={() => setResetTargetId(null)}>
              Keep edit
            </Button>
            <Button variant="danger" onClick={confirmResetSingleSection}>
              Confirm reset
            </Button>
          </>
        }
      >
        <p className="br-panel-copy">
          Your manual wording edit in this section will be discarded and replaced by the generated confirmed items.
        </p>
      </Dialog>

      <Dialog
        open={resetAllOpen}
        title="Reset entire brief to generated version?"
        onClose={() => setResetAllOpen(false)}
        actions={
          <>
            <Button variant="quiet" onClick={() => setResetAllOpen(false)}>
              Keep current edits
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                onResetAllSections();
                setResetAllOpen(false);
              }}
            >
              Confirm reset all
            </Button>
          </>
        }
      >
        <p className="br-panel-copy">
          Custom sections, manual wording edits, and section order will reset to match confirmed findings.
        </p>
      </Dialog>

      <Dialog
        open={removeTargetId !== null}
        title="Remove custom section?"
        onClose={() => setRemoveTargetId(null)}
        actions={
          <>
            <Button variant="quiet" onClick={() => setRemoveTargetId(null)}>
              Cancel
            </Button>
            <Button variant="danger" icon="trash" onClick={confirmRemoveCustomSection}>
              Confirm remove
            </Button>
          </>
        }
      >
        <p className="br-panel-copy">
          This removes your custom-added section from the working draft brief.
        </p>
      </Dialog>
    </div>
  );
}
