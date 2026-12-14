import { useState } from "react";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Field } from "../../components/ui/Field";
import { Icon } from "../../components/ui/Icon";
import { Notice, type NoticeTone } from "../../components/ui/Notice";
import { Select } from "../../components/ui/Select";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { TextArea } from "../../components/ui/TextArea";
import { MAX_INPUT_CHARS } from "../../constants";
import type { AnalysisMode } from "../../engine/types";
import { PrivacyNote } from "../PrivacyNote";
import { SessionFileControl } from "../components/SessionFileControl";

export type ClientInputSource = "" | "WhatsApp" | "Email" | "Call notes" | "Other";

const SOURCE_OPTIONS = [
  { value: "WhatsApp", label: "WhatsApp" },
  { value: "Email", label: "Email" },
  { value: "Call notes", label: "Call notes" },
  { value: "Other", label: "Other" }
] as const;

interface NewAnalysisScreenProps {
  projectName: string;
  clientName: string;
  inputSource: ClientInputSource;
  requestText: string;
  isLoading: boolean;
  hasAnalysis: boolean;
  lastMode: AnalysisMode | null;
  statusMessage: string | null;
  statusKind: "error" | "info" | null;
  canRetryAi: boolean;
  duplicatePromptOpen: boolean;
  onChangeProjectName: (value: string) => void;
  onChangeClientName: (value: string) => void;
  onChangeInputSource: (value: ClientInputSource) => void;
  onChangeRequestText: (value: string) => void;
  onCheckRequirements: () => void;
  onForceReanalyse: () => void;
  onRetryAi: () => void;
  onTryExample: () => void;
  onRequestClear: () => void;
  onViewResults?: () => void;
  onOpenSessionFile?: (rawJson: string) => void;
  sessionFileError?: string | null;
  isSignedIn?: boolean;
  onOpenPrivacy?: () => void;
}

const CHECKED_TOPICS = [
  "Clear requirements backed by verbatim client quotes",
  "Vague wording across style, timing, cost, or scope",
  "Missing decisions across deliverables, budget, dates, and acceptance",
  "Conditions and tentative phrasing (if, phase 2, depends)",
  "Explicit exclusions (features the client does not want)",
  "Contradictions between statements in the same message"
];

/**
 * Paste Client Request screen aligned with Panel 5: wide editor & action controls left,
 * tips & checks card right, clipboard Paste fallback, sample quick-load, Clear confirmation trigger,
 * metadata inputs, and local session-file open.
 */
export function NewAnalysisScreen({
  projectName,
  clientName,
  inputSource,
  requestText,
  isLoading,
  hasAnalysis,
  lastMode,
  statusMessage,
  statusKind,
  canRetryAi,
  duplicatePromptOpen,
  onChangeProjectName,
  onChangeClientName,
  onChangeInputSource,
  onChangeRequestText,
  onCheckRequirements,
  onForceReanalyse,
  onRetryAi,
  onTryExample,
  onRequestClear,
  onViewResults,
  onOpenSessionFile,
  sessionFileError = null,
  isSignedIn = false,
  onOpenPrivacy
}: NewAnalysisScreenProps) {
  const [pasteMessage, setPasteMessage] = useState<string | null>(null);
  const noticeTone: NoticeTone = statusKind === "error" ? "error" : "info";
  const hasAnyInputOrSession =
    requestText.length > 0 ||
    hasAnalysis ||
    projectName.trim().length > 0 ||
    clientName.trim().length > 0 ||
    inputSource !== "";

  async function handlePasteFromClipboard() {
    if (
      typeof navigator === "undefined" ||
      !navigator.clipboard ||
      typeof navigator.clipboard.readText !== "function"
    ) {
      setPasteMessage(
        "Clipboard read is unavailable in this browser. Paste manually with Ctrl+V or Cmd+V."
      );
      return;
    }

    try {
      const clipText = await navigator.clipboard.readText();
      if (!clipText) {
        setPasteMessage("Clipboard is empty. Copy the client text and paste with Ctrl+V or Cmd+V.");
        return;
      }
      setPasteMessage(null);
      onChangeRequestText(clipText);
    } catch {
      setPasteMessage(
        "Clipboard permission was blocked. Click inside the box and press Ctrl+V or Cmd+V."
      );
    }
  }

  return (
    <div className="br-screen-stack">
      <div className="br-new-split">
        <Card
          title="Paste client request"
          description="Nothing is modified or cut off when you check requirements."
          headingId="s-new-heading"
          actions={
            lastMode ? (
              <StatusBadge tone={lastMode === "ai_assisted" ? "accent" : "neutral"}>
                {lastMode === "ai_assisted"
                  ? "AI-assisted extraction, rule-checked evidence"
                  : "Rules-only check (AI unavailable)"}
              </StatusBadge>
            ) : undefined
          }
        >
          <div className="br-screen-stack">
            <div className="br-meta-grid">
              <Field id="project-name-input" label="Project name (optional)">
                {({ inputId, describedBy }) => (
                  <input
                    id={inputId}
                    type="text"
                    className="br-text-input"
                    value={projectName}
                    placeholder="Untitled project"
                    aria-describedby={describedBy}
                    onChange={(e) => onChangeProjectName(e.target.value)}
                  />
                )}
              </Field>

              <Field id="client-name-input" label="Client name (optional)">
                {({ inputId, describedBy }) => (
                  <input
                    id={inputId}
                    type="text"
                    className="br-text-input"
                    value={clientName}
                    placeholder="Optional client name"
                    aria-describedby={describedBy}
                    onChange={(e) => onChangeClientName(e.target.value)}
                  />
                )}
              </Field>

              <Select
                id="input-source-select"
                label="Where this text came from (optional)"
                value={inputSource}
                placeholderOption="Not specified"
                options={SOURCE_OPTIONS}
                onChange={(value) => onChangeInputSource(value as ClientInputSource)}
              />
            </div>
            <p className="br-field-hint">
              Label only. It does not change the analysis.
            </p>
          </div>

          <TextArea
            id="client-request-textarea"
            label="Client message"
            value={requestText}
            maxChars={MAX_INPUT_CHARS}
            rows={9}
            placeholder="Paste one client request, email, or message here."
            onChange={(nextVal) => {
              if (pasteMessage) {
                setPasteMessage(null);
              }
              onChangeRequestText(nextVal);
            }}
          />

          <div className="br-new-actions">
            <Button
              variant="secondary"
              size="sm"
              icon="clipboard"
              disabled={isLoading}
              onClick={() => {
                void handlePasteFromClipboard();
              }}
            >
              Paste from clipboard
            </Button>

            <Button
              variant="secondary"
              size="sm"
              icon="fileText"
              disabled={isLoading}
              onClick={onTryExample}
            >
              Try the example
            </Button>

            <Button
              variant="ghost"
              size="sm"
              icon="trash"
              disabled={!hasAnyInputOrSession}
              disabledReason="Nothing entered to clear yet."
              onClick={onRequestClear}
            >
              Clear
            </Button>

            {hasAnalysis && onViewResults && (
              <Button variant="secondary" size="sm" icon="eye" onClick={onViewResults}>
                View current findings
              </Button>
            )}
          </div>

          <div className="br-new-actions">
            <Button
              variant="primary"
              icon="check"
              loading={isLoading}
              onClick={onCheckRequirements}
            >
              Check requirements
            </Button>
          </div>

          {pasteMessage && <Notice tone="info" message={pasteMessage} />}

          {onOpenSessionFile && (
            <SessionFileControl
              onOpenSessionFile={onOpenSessionFile}
              openError={sessionFileError}
            />
          )}

          {duplicatePromptOpen && (
            <div className="br-banner-stack">
              <Notice
                tone="info"
                message="This text is already analysed. Analyse again?"
                action={
                  <Button variant="secondary" size="sm" onClick={onForceReanalyse}>
                    Analyse again
                  </Button>
                }
              />
            </div>
          )}

          {statusMessage && (
            <div className="br-banner-stack">
              <Notice
                tone={noticeTone}
                message={statusMessage}
                onRetry={canRetryAi && !isLoading ? onRetryAi : undefined}
                retryLabel="Retry AI analysis"
              />
            </div>
          )}
        </Card>

        <aside className="br-screen-stack" aria-label="Pasting tips and checks">
          <div className="br-tip-card">
            <div className="br-tip-card-head">
              <Icon name="lightbulb" size={18} />
              <span>Tip</span>
            </div>
            <p className="br-panel-copy">
              Paste the client&apos;s raw message rather than rewriting it first so quote checks match exact phrasing and flag unclear wording.
            </p>
          </div>

          <Card
            title="What BriefReady checks"
            description="Every finding stays tied to verbatim wording or marked Missing."
            headingId="what-checks-heading"
          >
            <ul className="br-checks-list">
              {CHECKED_TOPICS.map((topic) => (
                <li key={topic} className="br-checks-item">
                  <Icon name="check" size={16} />
                  <span>{topic}</span>
                </li>
              ))}
            </ul>
            <p className="br-field-hint">
              {lastMode
                ? `Last check mode: ${
                    lastMode === "ai_assisted"
                      ? "AI-assisted extraction, rule-checked evidence"
                      : "Rules-only check (AI unavailable)"
                  }.`
                : "Mode badge appears once an analysis completes."}
            </p>
          </Card>

          {isSignedIn ? (
            <div className="privacy-strip">
              <Icon name="shield" size={16} className="privacy-icon" />
              <div className="br-screen-stack">
                <p className="privacy-line">
                  Saved to your BriefReady account after analysis. AI checks send pasted text via our server to Google&apos;s Gemini API.
                </p>
                {onOpenPrivacy && (
                  <div>
                    <button type="button" className="br-inline-link-btn" onClick={onOpenPrivacy}>
                      AI &amp; privacy details
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <PrivacyNote />
          )}
        </aside>
      </div>
    </div>
  );
}
