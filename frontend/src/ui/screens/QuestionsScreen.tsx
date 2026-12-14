import { useState, type ReactNode } from "react";
import { MAX_QUESTIONS } from "../../data/questionTemplates";
import { RISK_LABELS } from "../../data/riskRules";
import type { Item, Question, RiskLevel } from "../../engine/types";
import { CopyButton } from "../../components/ui/CopyButton";
import { RiskBadge } from "../../components/ui/RiskBadge";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Dialog } from "../../components/ui/Dialog";
import { EmptyState } from "../../components/ui/EmptyState";
import { ProvenanceChip } from "../components/ProvenanceChip";
import {
  generatePlainQuestionsMessage,
  moveListItem,
  type EditableQuestionItem
} from "./workspaceDocState";

export interface AnsweredQuestionRecord {
  seq: number;
  question: Question;
  acceptedTitle: string;
  replyQuote: string | null;
}

interface QuestionsScreenProps {
  greeting: string;
  questions: EditableQuestionItem[];
  items?: Item[];
  answeredRecords?: AnsweredQuestionRecord[];
  replyComposer?: ReactNode;
  onChangeGreeting: (nextGreeting: string) => void;
  onChangeQuestion: (id: string, nextText: string) => void;
  onAddCustomQuestion?: (text: string) => void;
  onDeleteQuestion?: (id: string) => void;
  onReorderQuestions?: (nextQuestions: EditableQuestionItem[]) => void;
  onToggleIncludeInMessage?: (id: string) => void;
  onJumpToItem?: (itemId: string) => void;
  onOverrideRisk?: (itemId: string, nextLevel: RiskLevel) => void;
  onOpenReplyBox?: (question: Question) => void;
}

function computeQuestionRows(text: string): number {
  return Math.min(4, Math.max(1, Math.ceil(text.length / 56)));
}

/**
 * `S-Questions` (`Section 6`): Up to 7 risk-prioritized client questions supporting inline edits,
 * custom question additions (`Set by you`), confirmation-backed delete, keyboard-only Up/Down
 * reordering (zero drag-and-drop), template-only client message generator, copy controls, and
 * linked Reply Merge workflow.
 */
export function QuestionsScreen({
  greeting,
  questions,
  items = [],
  answeredRecords = [],
  replyComposer,
  onChangeGreeting,
  onChangeQuestion,
  onAddCustomQuestion,
  onDeleteQuestion,
  onReorderQuestions,
  onToggleIncludeInMessage,
  onJumpToItem,
  onOverrideRisk,
  onOpenReplyBox
}: QuestionsScreenProps) {
  const [addOpen, setAddOpen] = useState<boolean>(false);
  const [newQuestionText, setNewQuestionText] = useState<string>("");
  const [addError, setAddError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EditableQuestionItem | null>(null);
  const [showMessagePreview, setShowMessagePreview] = useState<boolean>(true);

  const itemsById = new Map(items.map((item) => [item.id, item]));
  const generatedMessage = generatePlainQuestionsMessage(greeting, questions);
  const canAddMore = questions.length < MAX_QUESTIONS;

  function handleAddSubmit() {
    const clean = newQuestionText.trim();
    if (!clean) {
      setAddError("Question wording cannot be empty.");
      return;
    }
    onAddCustomQuestion?.(clean);
    setNewQuestionText("");
    setAddError(null);
    setAddOpen(false);
  }

  return (
    <div className="br-screen-stack">
      <Card
        title="Client questions (max 7)"
        description="Ordered by Guess risk (High, Medium, Low), then fixed project-brief priority."
        headingId="questions-heading"
        actions={
          <div className="br-start-actions">
            <CopyButton
              text={generatedMessage}
              label="Copy all"
              buttonId="copy-questions-btn"
            />
          </div>
        }
      >
        <div className="question-row">
          <label htmlFor="questions-greeting" className="br-field-label">
            Greeting line
          </label>
          <textarea
            id="questions-greeting"
            rows={computeQuestionRows(greeting)}
            className="br-textarea question-textarea"
            value={greeting}
            onChange={(e) => onChangeGreeting(e.target.value)}
          />
        </div>

        {replyComposer}

        {questions.length === 0 ? (
          <EmptyState
            title="No open clarification questions needed"
            body="Unresolved or unclear requirements automatically generate questions here, or you can add a custom question above."
          />
        ) : (
          <ol className="question-items">
            {questions.map((q, index) => {
              const linkedItem = q.itemId ? itemsById.get(q.itemId) : undefined;
              const isOverridden = Boolean(linkedItem?.risk?.setByUser);
              const activeRiskLevel = q.riskLevel ?? linkedItem?.risk?.level ?? null;
              const included = q.includedInMessage !== false;

              return (
                <li
                  key={q.itemId ? `${q.itemId}-${q.decision}-${q.id}` : q.id}
                  className="question-row"
                >
                  <div className="question-header-row">
                    <div className="br-question-row-header">
                      <span className="br-question-num-circle" aria-hidden="true">
                        {index + 1}
                      </span>
                      <div className="item-badges">
                        <label htmlFor={`question-input-${q.id}`} className="br-field-label">
                          {q.id} ({q.decision})
                        </label>
                        {q.isCustom && <ProvenanceChip kind="user_edit" />}
                        {activeRiskLevel && (
                          <RiskBadge level={activeRiskLevel} setByUser={isOverridden} />
                        )}
                      </div>
                    </div>

                    <div className="question-risk-controls">
                      {linkedItem && linkedItem.risk && onOverrideRisk && (
                        <>
                          <label htmlFor={`q-risk-select-${q.id}`} className="sr-only">
                            Change guess risk for {q.id} ({q.decision})
                          </label>
                          <select
                            id={`q-risk-select-${q.id}`}
                            className="br-select question-risk-select"
                            value={activeRiskLevel ?? linkedItem.risk.level}
                            onChange={(e) =>
                              onOverrideRisk(linkedItem.id, e.target.value as RiskLevel)
                            }
                          >
                            <option value="high">{RISK_LABELS.high}</option>
                            <option value="medium">{RISK_LABELS.medium}</option>
                            <option value="low">{RISK_LABELS.low}</option>
                          </select>
                        </>
                      )}

                      {onToggleIncludeInMessage && (
                        <label className="br-context-toggle">
                          <input
                            type="checkbox"
                            checked={included}
                            onChange={() => onToggleIncludeInMessage(q.id)}
                          />
                          <span>Include in message</span>
                        </label>
                      )}
                    </div>
                  </div>

                  {q.riskReasons.length > 0 && (
                    <ul
                      className="question-risk-reasons"
                      aria-label={`Guess risk reasons for ${q.id}`}
                    >
                      {q.riskReasons.map((reason) => (
                        <li key={reason.code}>{reason.text}</li>
                      ))}
                    </ul>
                  )}

                  <textarea
                    id={`question-input-${q.id}`}
                    rows={computeQuestionRows(q.text)}
                    className="br-textarea question-textarea"
                    value={q.text}
                    onChange={(e) => onChangeQuestion(q.id, e.target.value)}
                  />

                  <div className="item-actions">
                    {onReorderQuestions && (
                      <>
                        <Button
                          variant="quiet"
                          size="sm"
                          disabled={index === 0}
                          aria-label={`Move ${q.id} up`}
                          onClick={() => onReorderQuestions(moveListItem(questions, index, -1))}
                        >
                          Move up
                        </Button>
                        <Button
                          variant="quiet"
                          size="sm"
                          disabled={index === questions.length - 1}
                          aria-label={`Move ${q.id} down`}
                          onClick={() => onReorderQuestions(moveListItem(questions, index, 1))}
                        >
                          Move down
                        </Button>
                      </>
                    )}

                    {linkedItem && onJumpToItem && (
                      <Button
                        variant="quiet"
                        size="sm"
                        icon="eye"
                        onClick={() => onJumpToItem(linkedItem.id)}
                      >
                        Linked item
                      </Button>
                    )}

                    <CopyButton text={q.text} label="Copy one" />

                    {onOpenReplyBox && (
                      <Button
                        variant="secondary"
                        size="sm"
                        icon="message"
                        onClick={() => onOpenReplyBox(q)}
                      >
                        Add client reply
                      </Button>
                    )}

                    {onDeleteQuestion && (
                      <Button
                        variant="danger"
                        size="sm"
                        icon="trash"
                        aria-label={`Delete question ${q.id}`}
                        onClick={() => setDeleteTarget(q)}
                      >
                        Delete
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        {onAddCustomQuestion && (
          <Button
            variant="secondary"
            icon="plus"
            className="br-add-question-banner-btn"
            disabled={!canAddMore}
            disabledReason={`Maximum of ${MAX_QUESTIONS} questions reached.`}
            onClick={() => {
              setAddError(null);
              setAddOpen(true);
            }}
          >
            Add custom question ({questions.length}/{MAX_QUESTIONS})
          </Button>
        )}
      </Card>

      <Card ariaLabel="Plain-text message generator">
        <div className="br-screen-stack">
          <div className="item-top-row">
            <div>
              <h3 className="group-heading">Plain-text message generator</h3>
              <p className="br-field-hint">
                Combines your greeting line and selected numbered questions directly from template (no AI generation).
              </p>
            </div>
            <div className="br-start-actions">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowMessagePreview((prev) => !prev)}
              >
                {showMessagePreview ? "Hide generated message" : "Generate message"}
              </Button>
              <CopyButton text={generatedMessage} label="Copy generated message" />
            </div>
          </div>

          {showMessagePreview && (
            <pre className="br-message-preview-box">{generatedMessage}</pre>
          )}
        </div>
      </Card>

      {answeredRecords.length > 0 && (
        <div className="answered-questions-block" aria-label="Answered questions">
          <h3 className="group-heading">
            Answered questions ({answeredRecords.length})
          </h3>
          <ul className="answered-questions-list">
            {answeredRecords.map((record) => (
              <li key={`${record.seq}-${record.question.id}`} className="answered-question-card">
                <div className="question-header-row">
                  <span className="br-field-label">
                    {record.question.id} ({record.question.decision})
                  </span>
                  <div className="item-badges">
                    <StatusBadge tone="confirmed" icon="check">
                      Answered
                    </StatusBadge>
                    <ProvenanceChip kind="client_reply" />
                  </div>
                </div>
                <p className="answered-question-prompt">{record.question.text}</p>
                <p className="item-reason">
                  <strong>Accepted answer:</strong> {record.acceptedTitle}
                  {record.replyQuote ? ` — Quote: “${record.replyQuote}”` : ""}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Dialog
        open={addOpen}
        title="Add custom question (Set by you)"
        onClose={() => setAddOpen(false)}
        actions={
          <>
            <Button variant="quiet" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleAddSubmit}>
              Add question
            </Button>
          </>
        }
      >
        <div className="br-screen-stack">
          <div className="br-field">
            <label htmlFor="custom-question-text" className="br-field-label">
              Question text (required)
            </label>
            <textarea
              id="custom-question-text"
              rows={3}
              className="br-textarea"
              value={newQuestionText}
              placeholder="e.g. Which email address should contact form submissions go to?"
              onChange={(e) => {
                setNewQuestionText(e.target.value);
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
        </div>
      </Dialog>

      <Dialog
        open={deleteTarget !== null}
        title="Delete question?"
        onClose={() => setDeleteTarget(null)}
        actions={
          <>
            <Button variant="quiet" onClick={() => setDeleteTarget(null)}>
              Keep question
            </Button>
            <Button
              variant="danger"
              icon="trash"
              onClick={() => {
                if (deleteTarget) {
                  onDeleteQuestion?.(deleteTarget.id);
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
          Remove {deleteTarget?.id}: &ldquo;{deleteTarget?.text}&rdquo; from this session&apos;s question list?
        </p>
      </Dialog>
    </div>
  );
}
