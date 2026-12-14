import { useMemo } from "react";
import type { Item, Question, RiskLevel } from "../../engine/types";
import { GUESS_RISK_HELP_TEXT, RISK_LABELS, RISK_SORT_WEIGHT } from "../../data/riskRules";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { EmptyState } from "../ui/EmptyState";
import { Notice } from "../ui/Notice";
import { RiskBadge } from "../ui/RiskBadge";
import { Select } from "../ui/Select";
import { StatusBadge } from "../ui/StatusBadge";

interface RiskScreenProps {
  items: Item[];
  questions: Question[];
  onOverrideRisk: (itemId: string, nextLevel: RiskLevel) => void;
  onInspectEvidence: (itemId: string) => void;
  onOpenQuestions: (item: Item) => void;
  onStartNewAnalysis: () => void;
}

function getCouldChangeSummary(item: Item): string {
  const firstReason = item.risk?.reasons[0]?.text;
  if (firstReason) {
    return firstReason;
  }
  return "Could change project deliverables, planning, or scope alignment if assumed without confirmation.";
}

/**
 * `S7` Risk screen: unresolved items sorted High -> Medium -> Low with rule-based reasons,
 * what could change wording (zero cost/time predictions), linked clarification question,
 * "View evidence" action, and user risk override ("Set by you").
 */
export function RiskScreen({
  items,
  questions,
  onOverrideRisk,
  onInspectEvidence,
  onOpenQuestions,
  onStartNewAnalysis
}: RiskScreenProps) {
  const unresolvedRanked = useMemo(() => {
    return [...items]
      .filter((item) => !item.dismissed && item.label !== "confirmed" && item.risk !== null)
      .sort((a, b) => {
        const wa = a.risk ? RISK_SORT_WEIGHT[a.risk.level] : 3;
        const wb = b.risk ? RISK_SORT_WEIGHT[b.risk.level] : 3;
        return wa - wb;
      });
  }, [items]);

  const questionByItemId = useMemo(
    () => new Map(questions.filter((q) => q.itemId !== null).map((q) => [q.itemId, q])),
    [questions]
  );

  if (items.length === 0) {
    return (
      <EmptyState
        title="No risk review yet"
        body="Nothing here yet. Paste a client message to start."
        action={
          <Button variant="primary" icon="plus" onClick={onStartNewAnalysis}>
            New Analysis
          </Button>
        }
      />
    );
  }

  return (
    <div className="br-screen-stack">
      <Notice
        tone="info"
        title="What Guess Risk means"
        message={`Risk shows how much an open question could matter. It does not mean the item is confirmed. ${GUESS_RISK_HELP_TEXT}`}
      />

      {unresolvedRanked.length === 0 ? (
        <EmptyState
          title="No unresolved risks active"
          body="All active requirements are confirmed. Open Requirements if you want to review or restore dismissed items."
          icon="check"
        />
      ) : (
        <div className="br-req-cards-stack">
          {unresolvedRanked.map((item) => {
            if (!item.risk) {
              return null;
            }
            const linkedQuestion = questionByItemId.get(item.id);
            return (
              <Card
                key={item.id}
                headingId={`risk-item-${item.id}`}
                className={`br-req-card item-${item.label}`}
              >
                <div className="br-screen-stack">
                  <div className="item-top-row">
                    <div className="item-badges">
                      <RiskBadge level={item.risk.level} setByUser={item.risk.setByUser} />
                      <StatusBadge status={item.label} />
                      <span className="decision-tag">{item.decision}</span>
                    </div>

                    <div className="item-actions">
                      <Button
                        variant="secondary"
                        size="sm"
                        icon="eye"
                        onClick={() => onInspectEvidence(item.id)}
                      >
                        View evidence
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        icon="message"
                        onClick={() => onOpenQuestions(item)}
                      >
                        Questions
                      </Button>
                    </div>
                  </div>

                  <h3 id={`risk-item-${item.id}`} className="item-title">
                    {item.title}
                  </h3>

                  {item.reason && <p className="item-reason">{item.reason}</p>}

                  <p className="item-note">
                    <strong>Could change:</strong> {getCouldChangeSummary(item)}
                  </p>

                  {linkedQuestion && (
                    <p className="br-field-hint">
                      <strong>Linked question:</strong> {linkedQuestion.text}
                    </p>
                  )}

                  <div className="risk-override-row">
                    <Select
                      id={`risk-screen-select-${item.id}`}
                      label="Change risk level"
                      value={item.risk.level}
                      options={[
                        { value: "high", label: RISK_LABELS.high },
                        { value: "medium", label: RISK_LABELS.medium },
                        { value: "low", label: RISK_LABELS.low }
                      ]}
                      onChange={(val) => onOverrideRisk(item.id, val as RiskLevel)}
                    />
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
