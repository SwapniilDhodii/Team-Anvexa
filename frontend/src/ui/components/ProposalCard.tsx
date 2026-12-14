import { useState } from "react";
import { PROPOSAL_KIND_LABELS } from "../../engine/proposals";
import type { Item, Proposal, ProposalKind } from "../../engine/types";
import { StatusBadge, type SemanticTone } from "../../components/ui/StatusBadge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import type { IconName } from "../../components/ui/Icon";
import { ProvenanceChip } from "./ProvenanceChip";
import { QuoteBlock } from "./QuoteBlock";

interface ProposalCardProps {
  proposal: Proposal;
  relatedItem?: Item;
  onAccept: (proposalId: string) => void;
  onReject: (proposalId: string) => void;
  onEdit: (proposalId: string, patch: { content?: string; reason?: string }) => void;
}

const KIND_META: Record<ProposalKind, { tone: SemanticTone; icon: IconName }> = {
  add_requirement: { tone: "unclear", icon: "plus" },
  reword: { tone: "neutral", icon: "fileText" },
  mark_exclusion: { tone: "exclusion", icon: "slash" },
  add_question: { tone: "accent", icon: "message" },
  flag_for_review: { tone: "risk-medium", icon: "warning" }
};

/**
 * Displays a single structured AI proposal inside AI Conversation (`Section 2.3`).
 * Nothing updates the project unless the user clicks Accept.
 */
export function ProposalCard({
  proposal,
  relatedItem,
  onAccept,
  onReject,
  onEdit
}: ProposalCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftContent, setDraftContent] = useState(proposal.content);
  const [draftReason, setDraftReason] = useState(proposal.reason);

  const kindMeta = KIND_META[proposal.kind];
  const kindLabel = PROPOSAL_KIND_LABELS[proposal.kind];

  function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    onEdit(proposal.id, { content: draftContent, reason: draftReason });
    setIsEditing(false);
  }

  return (
    <Card
      ariaLabel={`AI suggestion: ${kindLabel} — ${proposal.content}`}
      className="br-proposal-card"
    >
      <div className="item-top-row">
        <div className="item-badges">
          <StatusBadge tone={kindMeta.tone} icon={kindMeta.icon}>
            {kindLabel}
          </StatusBadge>
          {proposal.decision && <span className="decision-tag">{proposal.decision}</span>}
          {proposal.status === "accepted" && (
            <StatusBadge tone="unclear" icon="check">
              Accepted as suggestion
            </StatusBadge>
          )}
          {proposal.status === "rejected" && (
            <StatusBadge tone="neutral" icon="close">
              Rejected
            </StatusBadge>
          )}
        </div>
        <ProvenanceChip
          kind={proposal.status === "accepted" ? "ai_suggestion" : "ai_proposal"}
        />
      </div>

      {isEditing ? (
        <form className="item-edit-form" onSubmit={handleSaveEdit}>
          <div className="br-field">
            <label htmlFor={`prop-content-${proposal.id}`} className="br-field-label">
              Proposed wording (max 500 characters)
            </label>
            <textarea
              id={`prop-content-${proposal.id}`}
              className="br-textarea question-textarea"
              maxLength={500}
              value={draftContent}
              onChange={(e) => setDraftContent(e.target.value)}
            />
          </div>
          <div className="br-field">
            <label htmlFor={`prop-reason-${proposal.id}`} className="br-field-label">
              Reason
            </label>
            <input
              id={`prop-reason-${proposal.id}`}
              type="text"
              className="br-text-input"
              value={draftReason}
              onChange={(e) => setDraftReason(e.target.value)}
            />
          </div>
          <div className="item-actions">
            <Button type="submit" variant="primary" size="sm">
              Save wording
            </Button>
            <Button
              variant="quiet"
              size="sm"
              onClick={() => {
                setDraftContent(proposal.content);
                setDraftReason(proposal.reason);
                setIsEditing(false);
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <>
          <h4 className="item-title">{proposal.content}</h4>
          <p className="item-reason">{proposal.reason}</p>

          {relatedItem && (
            <div className="baseline-ref-box">
              <p className="br-field-label">
                Related item: {relatedItem.decision} — {relatedItem.title}
              </p>
              {relatedItem.quote && (
                <QuoteBlock label="Original client quote:" quote={relatedItem.quote} />
              )}
            </div>
          )}

          {proposal.quote && (!relatedItem || relatedItem.quote !== proposal.quote) && (
            <QuoteBlock label="Matched quote in request:" quote={proposal.quote} />
          )}

          {proposal.status === "pending" && (
            <div className="item-actions">
              <Button
                variant="primary"
                size="sm"
                icon="check"
                onClick={() => onAccept(proposal.id)}
              >
                Accept
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setDraftContent(proposal.content);
                  setDraftReason(proposal.reason);
                  setIsEditing(true);
                }}
              >
                Edit before accepting
              </Button>
              <Button
                variant="quiet"
                size="sm"
                icon="close"
                onClick={() => onReject(proposal.id)}
              >
                Reject
              </Button>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
