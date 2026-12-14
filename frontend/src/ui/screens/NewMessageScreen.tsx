import { useMemo, useState } from "react";
import { MAX_INPUT_CHARS } from "../../constants";
import { CHANGE_FINDING_KIND_LABELS } from "../../data/normalisationRules";
import { buildChangeSummaryText } from "../../engine/changeCheck";
import type {
  AnalysisMode,
  ChangeFinding,
  ChangeFindingKind,
  Item
} from "../../engine/types";
import { CopyButton } from "../../components/ui/CopyButton";
import { HighlightedText, type HighlightSegment } from "../HighlightedText";
import { RiskBadge } from "../../components/ui/RiskBadge";
import { StatusBadge, type SemanticTone } from "../../components/ui/StatusBadge";
import { Notice } from "../../components/ui/Notice";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import type { IconName } from "../../components/ui/Icon";
import { Card } from "../../components/ui/Card";
import { ProvenanceChip } from "../components/ProvenanceChip";
import { QuoteBlock } from "../components/QuoteBlock";
import { TextArea } from "../../components/ui/TextArea";

interface NewMessageScreenProps {
  currentBaselineCount: number;
  messageText: string;
  messageSourceText: string | null;
  mode: AnalysisMode | null;
  checks: {
    quotesFound: number;
    quotesTotal: number;
    rejectedCandidates: number;
  } | null;
  baselineSnapshot: Item[];
  findings: ChangeFinding[];
  historyCount: number;
  isLoading: boolean;
  canRetryAi: boolean;
  statusMessage: string | null;
  statusKind: "error" | "info" | null;
  onChangeMessageText: (nextText: string) => void;
  onRunChangeCheck: () => void;
  onCancelChangeCheck: () => void;
  onRetryChangeAi: () => void;
  onClearMessage: () => void;
  onAcceptFinding: (findingId: string) => void;
  onDismissFinding: (findingId: string) => void;
  onUndoLastAccepted: () => void;
}

const FINDING_GROUP_ORDER: ChangeFindingKind[] = [
  "new",
  "conflicts",
  "modifies",
  "repeats",
  "unclear"
];

const FINDING_META: Record<ChangeFindingKind, { tone: SemanticTone; icon: IconName }> = {
  new: { tone: "confirmed", icon: "plus" },
  conflicts: { tone: "risk-high", icon: "warning" },
  modifies: { tone: "risk-medium", icon: "gitCompare" },
  repeats: { tone: "neutral", icon: "fileText" },
  unclear: { tone: "unclear", icon: "question" }
};

/**
 * `S-NewMessage` (`Section 5C` / `Section 6`): Change Check composer and comparison screen.
 * Captures the baseline Confirmed snapshot when Check runs, highlights follow-up quotes side by side
 * with findings grouped by text kind (`New`, `Conflicts`, `Modifies`, `Repeats`, `Unclear`), shows
 * related baseline items & original quotes neutrally, and applies changes only on `Accept change`.
 */
export function NewMessageScreen({
  currentBaselineCount,
  messageText,
  messageSourceText,
  mode,
  checks,
  baselineSnapshot,
  findings,
  historyCount,
  isLoading,
  canRetryAi,
  statusMessage,
  statusKind,
  onChangeMessageText,
  onRunChangeCheck,
  onCancelChangeCheck,
  onRetryChangeAi,
  onClearMessage,
  onAcceptFinding,
  onDismissFinding,
  onUndoLastAccepted
}: NewMessageScreenProps) {
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(null);

  const baselineById = new Map(baselineSnapshot.map((item) => [item.id, item]));
  const summaryText = buildChangeSummaryText(findings, baselineSnapshot);

  const messageSegments = useMemo<HighlightSegment[]>(() => {
    if (messageSourceText === null) {
      return [];
    }
    const out: HighlightSegment[] = [];
    for (const finding of findings) {
      for (const span of finding.newItem.spans) {
        out.push({
          start: span.start,
          end: span.end,
          itemId: finding.id,
          label: finding.newItem.label,
          title: finding.newItem.title
        });
      }
    }
    return out;
  }, [messageSourceText, findings]);

  return (
    <div className="br-screen-stack">
      <Card
        title="Check a new client message"
        description={`Compared with details confirmed at the moment you clicked Check (${currentBaselineCount} Confirmed active now). Nothing changes unless you accept.`}
        headingId="change-check-heading"
        actions={
          <Button
            variant="secondary"
            size="sm"
            icon="undo"
            disabled={historyCount === 0}
            onClick={onUndoLastAccepted}
          >
            Undo last accepted change{historyCount > 0 ? ` (${historyCount})` : ""}
          </Button>
        }
      >
        {currentBaselineCount === 0 && (
          <Notice
            tone="info"
            message="No Confirmed baseline details exist yet. Confirm details in Findings or accept a reply first before checking follow-up changes."
          />
        )}

        <TextArea
          id="change-message-textarea"
          label="Follow-up client message"
          value={messageText}
          maxChars={MAX_INPUT_CHARS}
          rows={4}
          placeholder="Paste a new client message (for example: Replace contact form with booking. Launch on 10 August.)"
          onChange={onChangeMessageText}
          footer={
            <div className="br-new-actions">
              <Button
                variant="primary"
                loading={isLoading}
                disabled={isLoading}
                onClick={onRunChangeCheck}
              >
                {isLoading ? "Checking message..." : "Check message"}
              </Button>

              {isLoading && (
                <Button variant="secondary" icon="close" onClick={onCancelChangeCheck}>
                  Cancel
                </Button>
              )}

              <Button
                variant="quiet"
                icon="trash"
                disabled={isLoading}
                onClick={onClearMessage}
              >
                Clear message
              </Button>
            </div>
          }
        />

        {(isLoading || statusMessage) && (
          <div className="br-banner-stack">
            <Notice
              tone={statusKind === "error" && !isLoading ? "error" : "info"}
              message={isLoading ? "Checking client message..." : (statusMessage ?? "")}
              action={
                !isLoading && canRetryAi ? (
                  <Button variant="secondary" size="sm" onClick={onRetryChangeAi}>
                    Retry AI analysis
                  </Button>
                ) : undefined
              }
            />
          </div>
        )}
      </Card>

      {messageSourceText !== null && (
        <Card
          title={`Findings (${findings.length})`}
          description="Compared strictly with the Confirmed baseline snapshot captured when Check ran."
          headingId="change-findings-heading"
          actions={
            <div className="br-start-actions">
              {mode && (
                <StatusBadge
                  tone={mode === "ai_assisted" ? "accent" : "neutral"}
                  icon={mode === "ai_assisted" ? "shield" : "fileText"}
                >
                  {mode === "ai_assisted"
                    ? "AI-assisted extraction, rule-checked evidence"
                    : "Rules-only analysis"}
                </StatusBadge>
              )}
              {checks && (
                <span className="quote-check-line">
                  Message quotes verified: {checks.quotesFound} of {checks.quotesTotal}
                  {checks.rejectedCandidates > 0
                    ? ` (${checks.rejectedCandidates} AI candidates rejected)`
                    : ""}
                </span>
              )}
              <CopyButton
                text={summaryText}
                label="Copy summary"
                buttonId="copy-change-summary-btn"
              />
            </div>
          }
        >
          <div className="change-side-by-side">
            <div className="br-screen-stack" aria-label="Highlighted follow-up message">
              <h3 className="group-heading">New client message</h3>
              <p className="br-field-hint">
                Select any highlighted phrase to focus its comparison finding.
              </p>
              <div
                className="reply-highlight-box"
                role="region"
                aria-label="Follow-up client message wording"
              >
                <HighlightedText
                  text={messageSourceText}
                  segments={messageSegments}
                  selectedItemId={selectedFindingId}
                  onSelectItem={setSelectedFindingId}
                />
              </div>
            </div>

            <div className="br-screen-stack" aria-label="Change check findings">
              {findings.length === 0 ? (
                <EmptyState
                  title="No change findings"
                  body="No specific requirement details were detected in this message."
                />
              ) : (
                FINDING_GROUP_ORDER.map((kind) => {
                  const groupFindings = findings.filter((f) => f.kind === kind);
                  if (groupFindings.length === 0) {
                    return null;
                  }
                  const kindLabel = CHANGE_FINDING_KIND_LABELS[kind];
                  const kindMeta = FINDING_META[kind];

                  return (
                    <section
                      key={kind}
                      className="br-deliverables-group"
                      aria-label={`${kindLabel} findings`}
                    >
                      <h3 className="group-heading">
                        {kindLabel} ({groupFindings.length})
                      </h3>

                      <div className="group-cards">
                        {groupFindings.map((finding) => {
                          const baselineRef = finding.relatedItemId
                            ? baselineById.get(finding.relatedItemId)
                            : undefined;
                          const isSelected = finding.id === selectedFindingId;

                          return (
                            <article
                              key={finding.id}
                              className={`item-card change-finding-card finding-${finding.kind} ${
                                isSelected ? "is-selected" : ""
                              }`.trim()}
                              aria-label={`${kindLabel} finding for ${finding.newItem.decision}: ${finding.newItem.title}`}
                            >
                              <div className="item-top-row">
                                <div className="item-badges">
                                  <StatusBadge tone={kindMeta.tone} icon={kindMeta.icon}>
                                    {kindLabel}
                                  </StatusBadge>
                                  <span className="decision-tag">{finding.newItem.decision}</span>
                                  {finding.newItem.risk && (
                                    <RiskBadge
                                      level={finding.newItem.risk.level}
                                      setByUser={finding.newItem.risk.setByUser}
                                    />
                                  )}
                                </div>
                                <div className="item-meta-tags">
                                  <ProvenanceChip kind={finding.newItem.source} />
                                  <ProvenanceChip
                                    kind={
                                      finding.status === "accepted"
                                        ? "client_followup"
                                        : "client_message"
                                    }
                                  />
                                </div>
                              </div>

                              <h4 className="item-title">{finding.newItem.title}</h4>

                              {finding.newItem.quote !== null && (
                                <QuoteBlock
                                  label="New quote:"
                                  quote={finding.newItem.quote}
                                />
                              )}

                              {baselineRef && (
                                <div className="baseline-ref-box">
                                  <p className="br-field-label">
                                    Related baseline item: {baselineRef.title}
                                  </p>
                                  <p className="baseline-ref-quote">
                                    {baselineRef.quote !== null
                                      ? `Original quote: "${baselineRef.quote}"`
                                      : "No original quote"}
                                  </p>
                                </div>
                              )}

                              <p className="item-reason">{finding.explanation}</p>

                              {finding.newItem.aiNote && (
                                <p className="item-ai-note">
                                  <strong>AI note (not evidence):</strong> {finding.newItem.aiNote}
                                </p>
                              )}

                              {finding.status === "pending" ? (
                                <div className="item-actions">
                                  <Button
                                    variant="primary"
                                    size="sm"
                                    onClick={() => onAcceptFinding(finding.id)}
                                  >
                                    Accept change
                                  </Button>
                                  <Button
                                    variant="quiet"
                                    size="sm"
                                    onClick={() => onDismissFinding(finding.id)}
                                  >
                                    Dismiss
                                  </Button>
                                </div>
                              ) : (
                                <StatusBadge
                                  tone={finding.status === "accepted" ? "confirmed" : "neutral"}
                                  icon={finding.status === "accepted" ? "check" : "close"}
                                >
                                  {finding.status === "accepted"
                                    ? "Accepted (marked Changed after baseline)"
                                    : "Dismissed (no change applied)"}
                                </StatusBadge>
                              )}
                            </article>
                          );
                        })}
                      </div>
                    </section>
                  );
                })
              )}
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
