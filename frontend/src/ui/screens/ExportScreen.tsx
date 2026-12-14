import { useState } from "react";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { CopyButton } from "../../components/ui/CopyButton";
import { Icon } from "../../components/ui/Icon";
import { Notice } from "../../components/ui/Notice";
import { Tabs, type TabOption } from "../../components/ui/Tabs";
import type { BriefDocument } from "../../engine/brief";
import { SessionFileControl } from "../components/SessionFileControl";
import type { BriefSectionItem } from "./workspaceDocState";

type ExportPreviewMode = "brief" | "checklist" | "questions" | "pack";

interface ExportScreenProps {
  projectLabel: string;
  clientName: string;
  inputSource: string;
  briefDoc: BriefDocument;
  briefSections: BriefSectionItem[];
  briefText: string;
  checklistText: string;
  questionsText: string;
  completePackText: string;
  onAnnounce: (message: string) => void;
  onReturnToEditing: () => void;
  onSaveSessionFile?: () => string;
  onOpenSessionFile?: (rawJson: string) => void;
  sessionFileError?: string | null;
  isSignedIn?: boolean;
}

const INPUT_SOURCE_LABELS: Record<string, string> = {
  whatsapp: "WhatsApp",
  email: "Email",
  call_notes: "Call notes",
  other: "Other"
};

function buildSafeFileSlug(rawLabel: string): string {
  const cleaned = rawLabel
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "briefready-project";
}

/**
 * `S-Export` (`Section 6`): Client-side copy controls, `.txt` Blob download matching visible on-screen
 * preview text, and dedicated `@media print` brief layout that hides shell controls and preserves
 * every `"To be confirmed"` field cleanly.
 */
export function ExportScreen({
  projectLabel,
  clientName,
  inputSource,
  briefDoc,
  briefSections,
  briefText,
  checklistText,
  questionsText,
  completePackText,
  onAnnounce,
  onReturnToEditing,
  onSaveSessionFile,
  onOpenSessionFile,
  sessionFileError = null,
  isSignedIn = false
}: ExportScreenProps) {
  const [previewKind, setPreviewKind] = useState<ExportPreviewMode>("pack");
  const confirmedFieldsCount = briefDoc.fields.filter((f) => f.confirmed).length;
  const unresolvedFieldsCount = briefDoc.fields.length - confirmedFieldsCount;

  const previewTabOptions: TabOption<ExportPreviewMode>[] = [
    { id: "brief", label: "Project brief" },
    { id: "checklist", label: "Checklist" },
    { id: "questions", label: "Questions" },
    { id: "pack", label: "Complete pack" }
  ];

  const activePreviewText =
    previewKind === "brief"
      ? briefText
      : previewKind === "checklist"
        ? checklistText
        : previewKind === "questions"
          ? questionsText
          : completePackText;

  const activeFileSuffix =
    previewKind === "brief"
      ? "draft-brief"
      : previewKind === "checklist"
        ? "deliverables-checklist"
        : previewKind === "questions"
          ? "client-questions"
          : "working-pack";

  function handleCopyFeedback(copied: boolean, label: string) {
    if (copied) {
      onAnnounce(`${label} succeeded.`);
    } else {
      onAnnounce("Could not copy automatically. Select the preview text and copy manually.");
    }
  }

  function handleDownloadTextFile() {
    if (typeof document === "undefined" || typeof URL === "undefined") {
      return;
    }
    const filename = `${buildSafeFileSlug(projectLabel)}-${activeFileSuffix}.txt`;
    const blob = new Blob([activePreviewText], { type: "text/plain;charset=utf-8" });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(objectUrl);
    onAnnounce(`Downloaded ${filename}.`);
  }

  function handleSaveSessionJson() {
    if (!onSaveSessionFile || typeof document === "undefined" || typeof URL === "undefined") {
      return;
    }
    const serialized = onSaveSessionFile();
    const filename = `${buildSafeFileSlug(projectLabel)}-session.json`;
    const blob = new Blob([serialized], { type: "application/json;charset=utf-8" });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(objectUrl);
    onAnnounce(
      `Saved ${filename}. This file contains your client's text. Store it safely.`
    );
  }

  function handlePrintBrief() {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
    onAnnounce("Opened browser print dialog for the working brief.");
  }

  const formattedSource = INPUT_SOURCE_LABELS[inputSource] ?? "";

  return (
    <div className="br-screen-stack">
      <div className="br-no-print br-screen-stack">
        <div className="br-export-summary-banner" role="status">
          <Icon name="check" size={20} />
          <div className="br-screen-stack">
            <strong>
              Brief built from {confirmedFieldsCount} confirmed items. {unresolvedFieldsCount} items
              are still To be confirmed.
            </strong>
            <span className="br-panel-copy">
              Review the working brief, checklist, and clarification questions below before sharing.
            </span>
          </div>
        </div>

        {isSignedIn ? (
          <Notice
            tone="info"
            title="Synced to your account"
            message="Saved changes persist in your BriefReady account. Export a plain-text copy or PDF below anytime."
          />
        ) : (
          <Notice
            tone="warn"
            title="Not saved automatically"
            message="Refreshing clears this session. Download or copy what you need before you close this page."
          />
        )}

        <Card
          title="Review & Export"
          description="Copy individual outputs, download a plain-text file, print / save as PDF, or manage a local JSON session file."
          headingId="export-preview-heading"
          actions={
            <Button variant="quiet" size="sm" icon="arrowLeft" onClick={onReturnToEditing}>
              Return to editing
            </Button>
          }
        >
          <Tabs
            options={previewTabOptions}
            activeId={previewKind}
            onChange={setPreviewKind}
            ariaLabel="Choose document preview"
          />

          <div className="br-export-action-row">
            <CopyButton
              text={completePackText}
              label="Copy complete pack"
              buttonId="export-copy-pack-btn"
              onCopyFeedback={handleCopyFeedback}
            />
            <CopyButton
              text={briefText}
              label="Copy brief"
              buttonId="export-copy-brief-btn"
              onCopyFeedback={handleCopyFeedback}
            />
            <CopyButton
              text={checklistText}
              label="Copy checklist"
              buttonId="export-copy-checklist-btn"
              onCopyFeedback={handleCopyFeedback}
            />
            <CopyButton
              text={questionsText}
              label="Copy questions"
              buttonId="export-copy-questions-btn"
              onCopyFeedback={handleCopyFeedback}
            />
            <Button variant="primary" icon="download" onClick={handleDownloadTextFile}>
              Download as text file
            </Button>
            <Button variant="secondary" icon="print" onClick={handlePrintBrief}>
              Print / Save as PDF
            </Button>
          </div>

          <pre
            className="br-export-preview"
            aria-label="Export plain-text preview"
            tabIndex={0}
          >
            {activePreviewText}
          </pre>
        </Card>

        {(onSaveSessionFile || onOpenSessionFile) && (
          <Card
            title="Session file (local JSON)"
            description="Optional manual file save or reload. Nothing is saved automatically or stored in your browser."
            headingId="export-session-heading"
          >
            <SessionFileControl
              onSaveSessionFile={onSaveSessionFile ? handleSaveSessionJson : undefined}
              onOpenSessionFile={onOpenSessionFile}
              openError={sessionFileError}
            />
          </Card>
        )}
      </div>

      <section className="br-print-brief br-brief-preview-paper" aria-label="Printable draft brief">
        <div className="br-print-header">
          <h2 className="br-panel-title">{briefDoc.header}</h2>
          <p className="br-field-hint">
            Project: {projectLabel}
            {clientName.trim() ? ` | Client: ${clientName.trim()}` : ""}
            {formattedSource ? ` | Source: ${formattedSource}` : ""}
          </p>
          <p className="br-field-hint">{briefDoc.sourceLine}</p>
        </div>

        <dl className="br-brief-preview-list">
          {briefSections.map((section) => (
            <div key={section.id} className="br-brief-preview-row br-print-row">
              <dt className="br-brief-preview-term">{section.label}</dt>
              <dd className="br-brief-preview-val">
                {section.customValue ?? section.generatedValue}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
