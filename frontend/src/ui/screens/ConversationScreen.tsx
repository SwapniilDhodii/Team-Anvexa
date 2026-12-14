import { useMemo, useState, type KeyboardEvent } from "react";
import {
  CHAT_NEEDS_AI_MESSAGE,
  MAX_CHAT_HISTORY_TURNS,
  MAX_CHAT_MESSAGE_LENGTH
} from "../../api/chatClient";
import type { ChatMessage, Item, Proposal } from "../../engine/types";
import { CopyButton } from "../../components/ui/CopyButton";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { Tabs } from "../../components/ui/Tabs";
import { Notice } from "../../components/ui/Notice";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { EmptyState } from "../../components/ui/EmptyState";
import { Card } from "../../components/ui/Card";
import { Icon } from "../../components/ui/Icon";
import { ProposalCard } from "../components/ProposalCard";
import { SegmentedControl } from "../components/SegmentedControl";
import { TextArea } from "../../components/ui/TextArea";
import { OriginalView } from "./OriginalView";

export const SUGGESTED_CHAT_PROMPTS: readonly string[] = [
  "Explain the unclear requirements",
  "What information is missing?",
  "Identify contradictions",
  "Suggest questions for the client",
  "Review my brief"
];

interface ConversationScreenProps {
  originalText: string;
  items: Item[];
  selectedItemId: string | null;
  messages: ChatMessage[];
  proposals: Proposal[];
  proposalsByMessageId: Record<string, string[]>;
  composerText: string;
  includeBrief: boolean;
  isLoading: boolean;
  statusMessage: string | null;
  lastFailedPrompt: string | null;
  discardedProposalNotice: string | null;
  historyCount: number;
  onSelectItemFromSource: (itemId: string) => void;
  onChangeComposerText: (nextText: string) => void;
  onToggleIncludeBrief: (include: boolean) => void;
  onSendMessage: (messageText?: string) => void;
  onStopGenerating: () => void;
  onRetryFailedMessage: () => void;
  onClearConversation: () => void;
  onAcceptProposal: (proposalId: string) => void;
  onRejectProposal: (proposalId: string) => void;
  onEditProposal: (proposalId: string, patch: { content?: string; reason?: string }) => void;
  onUndoLastAccepted: () => void;
  onInspectItem: (itemId: string) => void;
  conversationSaveNote?: string;
}

/**
 * `AI Conversation` (`UI BRIEF v5.1 Section 2`): Three-region responsive workspace (`>=1280` three
 * columns, `1024-1279` drawer source, `<1024` segmented view) allowing questions about the project
 * without letting assistant output become Confirmed client evidence.
 */
export function ConversationScreen({
  originalText,
  items,
  selectedItemId,
  messages,
  proposals,
  proposalsByMessageId,
  composerText,
  includeBrief,
  isLoading,
  statusMessage,
  lastFailedPrompt,
  discardedProposalNotice,
  historyCount,
  onSelectItemFromSource,
  onChangeComposerText,
  onToggleIncludeBrief,
  onSendMessage,
  onStopGenerating,
  onRetryFailedMessage,
  onClearConversation,
  onAcceptProposal,
  onRejectProposal,
  onEditProposal,
  onUndoLastAccepted,
  onInspectItem,
  conversationSaveNote = "Not saved. Refreshing clears this conversation."
}: ConversationScreenProps) {
  const [rightPane, setRightPane] = useState<"summary" | "original">("summary");
  const [mobileView, setMobileView] = useState<"conversation" | "original" | "summary">(
    "conversation"
  );
  const [clearDialogOpen, setClearDialogOpen] = useState(false);

  const itemsById = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items]
  );
  const proposalsById = useMemo(
    () => new Map(proposals.map((p) => [p.id, p])),
    [proposals]
  );

  const activeItems = useMemo(
    () => items.filter((item) => !item.dismissed),
    [items]
  );
  const confirmedCount = activeItems.filter((i) => i.label === "confirmed").length;
  const unclearCount = activeItems.filter((i) => i.label === "unclear").length;
  const missingCount = activeItems.filter((i) => i.label === "missing").length;
  const awaitingReviewItems = useMemo(
    () =>
      activeItems
        .filter((i) => i.label === "unclear" || i.label === "missing")
        .slice(0, 6),
    [activeItems]
  );
  const pendingProposalsCount = proposals.filter((p) => p.status === "pending").length;
  const hasTruncatedHistory = messages.length > MAX_CHAT_HISTORY_TURNS;

  const itemPromptChips = useMemo(() => {
    const unclearSamples = activeItems
      .filter((item) => item.label === "unclear")
      .slice(0, 2)
      .map((item) => `Why is '${item.title}' unclear?`);
    return [...unclearSamples, ...SUGGESTED_CHAT_PROMPTS];
  }, [activeItems]);

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (!isLoading) {
        onSendMessage();
      }
    }
  }

  return (
    <div className="br-screen-stack">
      <div className="br-responsive-controls">
        <div className="br-mobile-segmented-wrap">
          <SegmentedControl
            ariaLabel="AI Conversation sections"
            options={[
              { id: "conversation", label: "Conversation" },
              { id: "original", label: "Original message" },
              { id: "summary", label: "Summary" }
            ]}
            activeId={mobileView}
            onChange={(nextId) => {
              const typed = nextId as "conversation" | "original" | "summary";
              setMobileView(typed);
              if (typed === "original" || typed === "summary") {
                setRightPane(typed);
              }
            }}
          />
        </div>
      </div>

      <div className={`br-chat-two-col is-chat-mobile-${mobileView}`}>
        <div className="br-chat-centre-col">
          <Card
            title="AI Conversation"
            description={conversationSaveNote}
            headingId="chat-panel-heading"
            actions={
              <div className="br-start-actions">
                <Button
                  variant="secondary"
                  size="sm"
                  icon="undo"
                  disabled={historyCount === 0}
                  onClick={onUndoLastAccepted}
                >
                  Undo last accepted change{historyCount > 0 ? ` (${historyCount})` : ""}
                </Button>
                <Button
                  variant="quiet"
                  size="sm"
                  icon="trash"
                  disabled={messages.length === 0 && !isLoading}
                  onClick={() => setClearDialogOpen(true)}
                >
                  Clear conversation
                </Button>
              </div>
            }
          >
            <div className="br-chat-context-bar">
              <p className="br-field-hint">
                The assistant can see: your request text, the findings on screen, and this conversation.
              </p>
              <label className="br-context-toggle">
                <input
                  type="checkbox"
                  checked={includeBrief}
                  onChange={(e) => onToggleIncludeBrief(e.target.checked)}
                />
                <span>Include the brief</span>
              </label>
            </div>

            {hasTruncatedHistory && (
              <Notice
                tone="info"
                message="Older messages are not included in the assistant's context."
              />
            )}

            {discardedProposalNotice && (
              <Notice tone="warn" message={discardedProposalNotice} />
            )}

            {statusMessage && (
              <Notice
                tone={lastFailedPrompt ? "error" : statusMessage === "Generation stopped." ? "info" : "error"}
                title={lastFailedPrompt ? statusMessage : undefined}
                message={lastFailedPrompt ? CHAT_NEEDS_AI_MESSAGE : statusMessage}
                action={
                  lastFailedPrompt && !isLoading ? (
                    <Button variant="secondary" size="sm" onClick={onRetryFailedMessage}>
                      Retry
                    </Button>
                  ) : undefined
                }
              />
            )}

            <div
              className="br-chat-log"
              role="log"
              aria-live="polite"
              aria-label="Conversation transcript"
            >
              {messages.length === 0 && !isLoading ? (
                <div className="br-screen-stack">
                  <EmptyState
                    title="Ask about this project request"
                    body="Ask the assistant to explain unclear wording, highlight missing information, spot contradictions, suggest client questions, or review your draft brief. Assistant replies are suggestions and never become client evidence."
                  />
                  <div className="filter-pills" role="group" aria-label="Suggested prompts">
                    {itemPromptChips.map((prompt) => (
                      <Button
                        key={prompt}
                        variant="secondary"
                        size="sm"
                        disabled={isLoading}
                        onClick={() => onSendMessage(prompt)}
                      >
                        {prompt}
                      </Button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => {
                  const attachedProposalIds = proposalsByMessageId[msg.id] ?? [];
                  const attachedProposals = attachedProposalIds
                    .map((pid) => proposalsById.get(pid))
                    .filter((p): p is Proposal => p !== undefined);

                  return (
                    <div
                      key={msg.id}
                      className={`br-chat-bubble ${
                        msg.role === "user" ? "is-user" : "is-assistant"
                      }`}
                    >
                      <div className="br-chat-bubble-head">
                        <div className="item-badges">
                          <span className="br-chat-sender-badge">
                            <Icon name={msg.role === "user" ? "user" : "message"} size={14} />
                            <strong>{msg.role === "user" ? "You" : "Assistant"}</strong>
                          </span>
                          {msg.role === "assistant" && (
                            <StatusBadge tone="unclear" icon="info">
                              AI suggestion. Not confirmed by the client.
                            </StatusBadge>
                          )}
                        </div>
                        {msg.role === "assistant" && (
                          <CopyButton text={msg.text} label="Copy" />
                        )}
                      </div>

                      <p className="br-chat-plain-text">{msg.text}</p>

                      {attachedProposals.length > 0 && (
                        <div
                          className="br-screen-stack"
                          aria-label="Proposed changes from this reply"
                        >
                          {attachedProposals.map((proposal) => (
                            <ProposalCard
                              key={proposal.id}
                              proposal={proposal}
                              relatedItem={
                                proposal.relatedItemId
                                  ? itemsById.get(proposal.relatedItemId)
                                  : undefined
                              }
                              onAccept={onAcceptProposal}
                              onReject={onRejectProposal}
                              onEdit={onEditProposal}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}

              {isLoading && (
                <div className="br-chat-bubble is-assistant" role="status">
                  <div className="br-progress-status-row">
                    <span className="br-spinner" aria-hidden="true" />
                    <span>Thinking...</span>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon="close"
                      onClick={onStopGenerating}
                    >
                      Stop generating
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {messages.length > 0 && (
              <div className="filter-pills" role="group" aria-label="Quick prompt suggestions">
                {SUGGESTED_CHAT_PROMPTS.map((prompt) => (
                  <Button
                    key={prompt}
                    variant="quiet"
                    size="sm"
                    disabled={isLoading}
                    onClick={() => onSendMessage(prompt)}
                  >
                    {prompt}
                  </Button>
                ))}
              </div>
            )}

            <div className="br-screen-stack">
              <TextArea
                id="chat-composer-textarea"
                label="Message about this project"
                value={composerText}
                maxChars={MAX_CHAT_MESSAGE_LENGTH}
                rows={3}
                placeholder="Ask a question about this request (Enter sends, Shift+Enter adds a line)..."
                onChange={onChangeComposerText}
                onKeyDown={handleComposerKeyDown}
                hint="Limit 2,000 characters. Press Enter to send or Shift+Enter for a new line."
              />

              <div className="br-new-actions">
                <Button
                  variant="primary"
                  icon="send"
                  loading={isLoading}
                  onClick={() => onSendMessage()}
                >
                  Send
                </Button>
                {lastFailedPrompt && !isLoading && (
                  <Button variant="secondary" onClick={onRetryFailedMessage}>
                    Retry failed message
                  </Button>
                )}
              </div>
            </div>
          </Card>
        </div>

        <aside className="br-screen-stack br-chat-summary-col" aria-label="Conversation side panel">
          <Tabs
            ariaLabel="Conversation reference pane"
            activeId={rightPane}
            onChange={setRightPane}
            options={[
              { id: "summary", label: "Summary" },
              { id: "original", label: "Original message" }
            ]}
          />

          {rightPane === "original" ? (
            <div id="chat-region-source">
              <OriginalView
                originalText={originalText}
                items={items}
                selectedItemId={selectedItemId}
                onSelectItem={onSelectItemFromSource}
              />
            </div>
          ) : (
            <Card
              title="Project summary"
              description="Current findings and AI suggestions awaiting your decision."
              headingId="chat-summary-heading"
            >
              <div className="item-badges">
                <StatusBadge tone="confirmed" icon="check">
                  {confirmedCount} Confirmed
                </StatusBadge>
                <StatusBadge tone="unclear" icon="question">
                  {unclearCount} Unclear
                </StatusBadge>
                <StatusBadge tone="missing" icon="dashedCircle">
                  {missingCount} Missing
                </StatusBadge>
                <StatusBadge tone="neutral">
                  Pending proposals: {pendingProposalsCount}
                </StatusBadge>
              </div>

              <div className="br-screen-stack">
                <h3 className="group-heading">Items awaiting review</h3>
                {awaitingReviewItems.length === 0 ? (
                  <p className="br-field-hint">No unclear or missing items active.</p>
                ) : (
                  <ul className="plain-list">
                    {awaitingReviewItems.map((item) => (
                      <li key={item.id}>
                        <Button
                          variant="quiet"
                          size="sm"
                          onClick={() => onInspectItem(item.id)}
                        >
                          {item.decision}: {item.title}
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Card>
          )}
        </aside>
      </div>

      <Dialog
        open={clearDialogOpen}
        title="Clear conversation?"
        onClose={() => setClearDialogOpen(false)}
        actions={
          <>
            <Button variant="quiet" onClick={() => setClearDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              icon="trash"
              onClick={() => {
                onClearConversation();
                setClearDialogOpen(false);
              }}
            >
              Confirm clear conversation
            </Button>
          </>
        }
      >
        <p>
          Clearing removes all chat messages and pending proposals from browser memory for this session.
        </p>
      </Dialog>
    </div>
  );
}
