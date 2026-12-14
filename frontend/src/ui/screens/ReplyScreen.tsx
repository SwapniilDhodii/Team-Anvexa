import { useEffect, useMemo, useRef, useState } from "react";
import { MAX_INPUT_CHARS } from "../../constants";
import type { NoAnswerOutcome } from "../../engine/reply";
import type {
  AnalysisMode,
  Item,
  Label,
  Question,
  ReplyProposal
} from "../../engine/types";
import { HighlightedText, type HighlightSegment } from "../HighlightedText";
import { RiskBadge } from "../../components/ui/RiskBadge";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { Notice } from "../../components/ui/Notice";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ProvenanceChip } from "../components/ProvenanceChip";
import { QuoteBlock } from "../components/QuoteBlock";
import { TextArea } from "../../components/ui/TextArea";
import { getLabelDisplay } from "../components/itemDisplay";

interface ReplyScreenProps {
  openQuestions: Question[];
  selectedQuestionIds: string[];
  replyText: string;
  replySourceText: string | null;
  replyMode: AnalysisMode | null;
  replyChecks: {
    quotesFound: number;
    quotesTotal: number;
    rejectedCandidates: number;
  } | null;
  historyCount?: number;
  isLoading: boolean;
  canRetryAi: boolean;
  statusMessage: string | null;
  statusKind: "error" | "info" | null;
  proposals: ReplyProposal[];
  noAnswerNotes: NoAnswerOutcome[];
  conflictsByProposalId: Record<string, Item[]>;
  onToggleQuestion: (questionId: string) => void;
  onChangeReplyText: (nextText: string) => void;
  onAnalyseReply: () => void;
  onCancelReply: () => void;
  onRetryReplyAi: () => void;
  onClearReply: () => void;
  onClose: () => void;
  onAcceptProposal: (proposalId: string, confirmConflict: boolean) => void;
  onRejectProposal: (proposalId: string) => void;
  onEditProposal: (
    proposalId: string,
    patch: { title?: string; label?: Label; note?: string }
  ) => void;
  onUndoLastAccepted?: () => void;
}

/**
 * `S-Reply` (`Section 5B` / `Section 6`): Question-linked Reply Merge composer and review panel.
 * Displays side-by-side Question | Client reply with matched phrase highlighted | Proposed item.
 * Nothing updates the brief unless the user explicitly clicks Accept (plus extra conflict confirmation).
 */
export function ReplyScreen({
  openQuestions,
  selectedQuestionIds,
  replyText,
  replySourceText,
  replyMode,
  replyChecks,
  historyCount = 0,
  isLoading,
  canRetryAi,
  statusMessage,
  statusKind,
  proposals,
  noAnswerNotes,
  conflictsByProposalId,
  onToggleQuestion,
  onChangeReplyText,
  onAnalyseReply,
  onCancelReply,
  onRetryReplyAi,
  onClearReply,
  onClose,
  onAcceptProposal,
  onRejectProposal,
  onEditProposal,
  onUndoLastAccepted
}: ReplyScreenProps) {
  const containerRef = useRef<HTMLElement | null>(null);
  const [editingProposalId, setEditingProposalId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState<string>("");
  const [draftLabel, setDraftLabel] = useState<Label>("confirmed");
  const [draftNote, setDraftNote] = useState<string>("");
  const [confirmedConflicts, setConfirmedConflicts] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const field = document.getElementById("reply-input-textarea");
    if (field && typeof (field as HTMLElement).focus === "function") {
      (field as HTMLElement).focus();
    }
  }, []);

  const replyHighlightSegments = useMemo<HighlightSegment[]>(() => {
    if (replySourceText === null) {
      return [];
    }
    const out: HighlightSegment[] = [];
    for (const proposal of proposals) {
      for (const span of proposal.proposedItem.spans) {
        out.push({
          start: span.start,
          end: span.end,
          itemId: proposal.id,
          label: proposal.proposedItem.label,
          title: proposal.proposedItem.title
        });
      }
    }
    return out;
  }, [replySourceText, proposals]);

  function startEditing(proposal: ReplyProposal) {
    setEditingProposalId(proposal.id);
    setDraftTitle(proposal.proposedItem.title);
    setDraftLabel(proposal.proposedItem.label);
    setDraftNote(proposal.proposedItem.note);
  }

  function submitEdit(proposalId: string) {
    onEditProposal(proposalId, {
      title: draftTitle,
      label: draftLabel,
      note: draftNote
    });
    setEditingProposalId(null);
  }

  const targetQuestions = openQuestions.filter((q) =>
    selectedQuestionIds.includes(q.id)
  );
  const questionsById = new Map(openQuestions.map((q) => [q.id, q]));
  const showResults =
    replySourceText !== null &&
    (proposals.length > 0 || noAnswerNotes.length > 0);

  return (
    <section
      ref={containerRef}
      className="reply-merge-panel"
      aria-labelledby="reply-panel-heading"
      onKeyDown={(e) => {
        if (e.key === "Escape" && !isLoading) {
          onClose();
        }
      }}
    >
      <Card
        title="Check client reply"
        description="Select which question(s) this reply answers. Nothing applies until you click Accept."
        headingId="reply-panel-heading"
        actions={
          <div className="br-start-actions">
            {onUndoLastAccepted && (
              <Button
                variant="secondary"
                size="sm"
                icon="undo"
                disabled={historyCount === 0}
                onClick={onUndoLastAccepted}
              >
                Undo last accepted change{historyCount > 0 ? ` (${historyCount})` : ""}
              </Button>
            )}
            <Button variant="quiet" size="sm" onClick={onClose} disabled={isLoading}>
              Close reply box
            </Button>
          </div>
        }
      >
        {openQuestions.length > 0 && (
          <fieldset className="reply-targets-fieldset">
            <legend className="br-field-label">Questions this reply answers</legend>
            <div className="reply-targets-grid">
              {openQuestions.map((q) => {
                const checked = selectedQuestionIds.includes(q.id);
                return (
                  <label key={q.id} className="reply-target-checkbox">
                    <input
                      type="checkbox"
                      className="checklist-checkbox"
                      checked={checked}
                      disabled={isLoading}
                      onChange={() => onToggleQuestion(q.id)}
                    />
                    <span>
                      <strong>
                        {q.id} ({q.decision})
                      </strong>
                      : {q.text}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}

        <TextArea
          id="reply-input-textarea"
          label="Client reply text"
          value={replyText}
          maxChars={MAX_INPUT_CHARS}
          rows={4}
          placeholder="Paste the client reply here (for example: Budget is $1500, target launch August 10)."
          onChange={onChangeReplyText}
          footer={
            <div className="br-new-actions">
              <Button
                variant="primary"
                size="sm"
                loading={isLoading}
                disabled={isLoading || selectedQuestionIds.length === 0}
                onClick={onAnalyseReply}
              >
                {isLoading ? "Checking reply..." : "Check reply"}
              </Button>

              {isLoading && (
                <Button variant="secondary" size="sm" icon="close" onClick={onCancelReply}>
                  Cancel
                </Button>
              )}

              <Button
                variant="quiet"
                size="sm"
                icon="trash"
                disabled={isLoading}
                onClick={onClearReply}
              >
                Clear reply
              </Button>
            </div>
          }
        />

        {(isLoading || statusMessage) && (
          <div className="br-banner-stack">
            <Notice
              tone={statusKind === "error" && !isLoading ? "error" : "info"}
              message={isLoading ? "Analysing reply..." : (statusMessage ?? "")}
              action={
                !isLoading && canRetryAi ? (
                  <Button variant="secondary" size="sm" onClick={onRetryReplyAi}>
                    Retry AI analysis
                  </Button>
                ) : undefined
              }
            />
          </div>
        )}
      </Card>

      {showResults && replySourceText !== null && (
        <div className="br-screen-stack">
          {replyMode && (
            <div className="item-top-row">
              <StatusBadge
                tone={replyMode === "ai_assisted" ? "accent" : "neutral"}
                icon={replyMode === "ai_assisted" ? "shield" : "fileText"}
              >
                {replyMode === "ai_assisted"
                  ? "AI-assisted extraction, rule-checked evidence"
                  : "Rules-only analysis"}
              </StatusBadge>
              {replyChecks && (
                <span className="quote-check-line">
                  Reply quotes verified: {replyChecks.quotesFound} of {replyChecks.quotesTotal}
                  {replyChecks.rejectedCandidates > 0
                    ? ` (${replyChecks.rejectedCandidates} AI candidates rejected)`
                    : ""}
                </span>
              )}
            </div>
          )}

          {noAnswerNotes.map((entry) => (
            <Notice
              key={`${entry.questionId}-${entry.decision}`}
              tone="info"
              message={entry.note}
            />
          ))}

          {proposals.length > 0 && (
            <div className="br-reply-three-col">
              <Card ariaLabel="Targeted client questions">
                <div className="br-screen-stack">
                  <h3 className="br-evidence-subheading">Question</h3>
                  <ul className="plain-list">
                    {targetQuestions.map((q) => (
                      <li key={q.id}>
                        <strong>
                          {q.id} ({q.decision}):
                        </strong>{" "}
                        {q.text}
                      </li>
                    ))}
                  </ul>
                </div>
              </Card>

              <Card ariaLabel="Matched client reply wording">
                <div className="br-screen-stack">
                  <h3 className="br-evidence-subheading">Client reply (highlighted)</h3>
                  <div className="reply-highlight-box" role="region" aria-label="Client reply text">
                    <HighlightedText
                      text={replySourceText}
                      segments={replyHighlightSegments}
                    />
                  </div>
                </div>
              </Card>

              <div className="br-screen-stack" aria-label="Proposed reply updates">
                <h3 className="br-evidence-subheading">Proposed item</h3>
                {proposals.map((proposal) => {
                  const labelMeta = getLabelDisplay(proposal.proposedItem.label);
                  const linkedQuestion = questionsById.get(proposal.questionId);
                  const conflicts = conflictsByProposalId[proposal.id] ?? [];
                  const hasConflict = conflicts.length > 0;
                  const conflictConfirmed = Boolean(confirmedConflicts[proposal.id]);
                  const isEditing = editingProposalId === proposal.id;

                  return (
                    <article
                      key={proposal.id}
                      className={`item-card item-${proposal.proposedItem.label} reply-proposal-card`}
                      aria-label={`Reply proposal for ${proposal.questionId} (${proposal.decision}): ${proposal.proposedItem.title}`}
                    >
                      <div className="item-top-row">
                        <div className="item-badges">
                          <StatusBadge tone={labelMeta.tone} icon={labelMeta.icon}>
                            {labelMeta.text}
                          </StatusBadge>
                          <span className="decision-tag">
                            {proposal.questionId} ({proposal.decision})
                          </span>
                          {proposal.proposedItem.risk && (
                            <RiskBadge
                              level={proposal.proposedItem.risk.level}
                              setByUser={proposal.proposedItem.risk.setByUser}
                            />
                          )}
                        </div>
                        <div className="item-meta-tags">
                          <ProvenanceChip kind={proposal.proposedItem.source} />
                          <ProvenanceChip kind="client_reply" />
                        </div>
                      </div>

                      {linkedQuestion && (
                        <p className="br-field-hint">
                          <strong>Answering:</strong> {linkedQuestion.text}
                        </p>
                      )}

                      <h4 className="item-title">{proposal.proposedItem.title}</h4>

                      {proposal.proposedItem.quote !== null && (
                        <QuoteBlock
                          label="Quote (from client reply):"
                          quote={proposal.proposedItem.quote}
                        />
                      )}

                      <p className="item-reason">{proposal.note}</p>

                      {proposal.proposedItem.flags.length > 0 && (
                        <ul className="flag-list" aria-label="Detected caution flags">
                          {proposal.proposedItem.flags.map((flag, idx) => (
                            <li key={`${flag.type}-${flag.start}-${idx}`}>
                              <strong>{flag.type}:</strong> {flag.note}
                            </li>
                          ))}
                        </ul>
                      )}

                      {proposal.proposedItem.aiNote && (
                        <p className="item-ai-note">
                          <strong>AI note (not evidence):</strong> {proposal.proposedItem.aiNote}
                        </p>
                      )}

                      {hasConflict && proposal.status === "pending" && (
                        <div className="reply-conflict-box" role="alert">
                          <p className="br-field-label">
                            Conflicts with an already Confirmed detail:
                          </p>
                          <ul className="plain-list">
                            {conflicts.map((c) => (
                              <li key={c.id}>
                                <strong>{c.title}</strong>
                                {c.quote ? ` (Quote: "${c.quote}")` : ""}
                              </li>
                            ))}
                          </ul>
                          <label className="br-context-toggle">
                            <input
                              type="checkbox"
                              className="checklist-checkbox"
                              checked={conflictConfirmed}
                              onChange={(e) =>
                                setConfirmedConflicts((prev) => ({
                                  ...prev,
                                  [proposal.id]: e.target.checked
                                }))
                              }
                            />
                            <span>
                              I confirm replacing the confirmed detail above with this reply.
                            </span>
                          </label>
                        </div>
                      )}

                      {isEditing && proposal.status === "pending" ? (
                        <form
                          className="item-edit-form"
                          onSubmit={(e) => {
                            e.preventDefault();
                            submitEdit(proposal.id);
                          }}
                        >
                          <div className="edit-grid">
                            <div className="br-field">
                              <label htmlFor={`reply-edit-title-${proposal.id}`} className="br-field-label">
                                Value
                              </label>
                              <input
                                id={`reply-edit-title-${proposal.id}`}
                                type="text"
                                className="br-text-input"
                                value={draftTitle}
                                onChange={(e) => setDraftTitle(e.target.value)}
                              />
                            </div>

                            <div className="br-field">
                              <label htmlFor={`reply-edit-label-${proposal.id}`} className="br-field-label">
                                Label
                              </label>
                              <select
                                id={`reply-edit-label-${proposal.id}`}
                                className="br-select"
                                value={draftLabel}
                                onChange={(e) => setDraftLabel(e.target.value as Label)}
                              >
                                <option value="confirmed">Confirmed</option>
                                <option value="unclear">Unclear</option>
                              </select>
                            </div>
                          </div>

                          <div className="br-field">
                            <label htmlFor={`reply-edit-note-${proposal.id}`} className="br-field-label">
                              Note
                            </label>
                            <input
                              id={`reply-edit-note-${proposal.id}`}
                              type="text"
                              className="br-text-input"
                              value={draftNote}
                              onChange={(e) => setDraftNote(e.target.value)}
                            />
                          </div>

                          <div className="item-actions">
                            <Button type="submit" variant="primary" size="sm">
                              Save proposal edit
                            </Button>
                            <Button
                              variant="quiet"
                              size="sm"
                              onClick={() => setEditingProposalId(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        </form>
                      ) : proposal.status === "pending" ? (
                        <div className="item-actions">
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={hasConflict && !conflictConfirmed}
                            onClick={() => onAcceptProposal(proposal.id, conflictConfirmed)}
                          >
                            {hasConflict ? "Accept conflicting change" : "Accept"}
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => startEditing(proposal)}
                          >
                            Edit before accepting
                          </Button>
                          <Button
                            variant="quiet"
                            size="sm"
                            onClick={() => onRejectProposal(proposal.id)}
                          >
                            Reject
                          </Button>
                        </div>
                      ) : (
                        <StatusBadge
                          tone={proposal.status === "accepted" ? "confirmed" : "neutral"}
                          icon={proposal.status === "accepted" ? "check" : "close"}
                        >
                          {proposal.status === "accepted"
                            ? "Accepted into brief"
                            : "Rejected (no change applied)"}
                        </StatusBadge>
                      )}
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
