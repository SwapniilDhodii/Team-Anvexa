import { useState } from "react";
import { getOriginLabel, type BriefDocument, type ChecklistDocument } from "../../engine/brief";
import type { AnalysisResult, HistoryEntry, Item } from "../../engine/types";
import { RiskBadge } from "../../components/ui/RiskBadge";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { ProvenanceChip } from "../components/ProvenanceChip";
import { QuoteBlock } from "../components/QuoteBlock";
import { Table } from "../components/Table";
import { Tabs, type TabOption } from "../../components/ui/Tabs";
import {
  extractContradictionQuotes,
  isContradictionItem
} from "../components/itemDisplay";
import type { AnsweredQuestionRecord } from "./QuestionsScreen";
import {
  generatePlainQuestionsMessage,
  type BriefSectionItem,
  type CustomDeliverableItem,
  type EditableQuestionItem
} from "./workspaceDocState";

type FinalSubTabId =
  | "final-brief"
  | "final-deliverables"
  | "final-questions"
  | "final-evidence"
  | "final-unresolved";

export type FinalJumpTarget =
  | "overview"
  | "confirmed"
  | "unclear"
  | "missing"
  | "exclusions"
  | "evidence"
  | "requirements"
  | "brief"
  | "checklist"
  | "questions"
  | "export";

interface FinalReviewScreenProps {
  briefDoc: BriefDocument;
  briefSections: BriefSectionItem[];
  checklist: ChecklistDocument;
  customDeliverables: CustomDeliverableItem[];
  greeting: string;
  questions: EditableQuestionItem[];
  answeredRecords: AnsweredQuestionRecord[];
  result: AnalysisResult;
  history: HistoryEntry[];
  onReturnToEditing: () => void;
  onJumpTab: (tab: FinalJumpTarget) => void;
  onInspectItem: (itemId: string) => void;
}

interface ProvenanceAuditRow {
  id: string;
  sourceLabel: string;
  count: number;
  note: string;
}

function getActiveCounts(items: Item[]) {
  const active = items.filter((item) => !item.dismissed);
  return {
    active,
    confirmed: active.filter((i) => i.label === "confirmed").length,
    unclear: active.filter((i) => i.label === "unclear").length,
    missing: active.filter((i) => i.label === "missing").length,
    exclusions: active.filter((i) => i.isExclusion),
    contradictions: active.filter((i) => isContradictionItem(i)),
    unresolved: active.filter((i) => i.label === "unclear" || i.label === "missing")
  };
}

/**
 * `S-Final` (`Section 6`): Final session review organizing the working draft brief,
 * deliverables ticks, client clarification questions, evidence & provenance audit, and
 * unresolved points under five accessible sub-tabs with zero readiness wording.
 */
export function FinalReviewScreen({
  briefDoc,
  briefSections,
  checklist,
  customDeliverables,
  greeting,
  questions,
  answeredRecords,
  result,
  history,
  onReturnToEditing,
  onJumpTab,
  onInspectItem
}: FinalReviewScreenProps) {
  const [subTab, setSubTab] = useState<FinalSubTabId>("final-brief");

  const stats = getActiveCounts(result.items);
  const totalDeliverables = checklist.items.length + customDeliverables.length;
  const tickedDeliverables =
    checklist.items.filter((row) => row.checked).length +
    customDeliverables.filter((row) => row.checked).length;

  const clientRequestCount = stats.active.filter((i) => i.origin === "client_request").length;
  const clientReplyCount = stats.active.filter((i) => i.origin === "client_reply").length;
  const followupCount = stats.active.filter((i) => i.origin === "client_followup").length;
  const userEditItemsCount = stats.active.filter((i) => i.origin === "user_edit").length;
  const userBriefEditsCount = briefSections.filter(
    (s) => s.customValue !== null || s.isCustom
  ).length;
  const userCustomQuestionsCount = questions.filter((q) => q.isCustom).length;
  const rulesItemCount = stats.active.filter((i) => i.source === "rules").length;
  const aiItemCount = stats.active.filter((i) => i.source === "ai").length;

  const provenanceRows: ProvenanceAuditRow[] = [
    {
      id: "prov-request",
      sourceLabel: getOriginLabel("client_request"),
      count: clientRequestCount,
      note: "Active items grounded in the initial request message."
    },
    {
      id: "prov-reply",
      sourceLabel: getOriginLabel("client_reply"),
      count: clientReplyCount,
      note: "Active items accepted from linked client replies."
    },
    {
      id: "prov-followup",
      sourceLabel: getOriginLabel("client_followup"),
      count: followupCount,
      note: "Active items updated after accepted follow-up message changes."
    },
    {
      id: "prov-user",
      sourceLabel: getOriginLabel("user_edit"),
      count:
        userEditItemsCount +
        userBriefEditsCount +
        customDeliverables.length +
        userCustomQuestionsCount,
      note: "Manual edits and custom additions across requirements, brief sections, deliverables, and questions."
    },
    {
      id: "prov-rules",
      sourceLabel: "Found by rules",
      count: rulesItemCount,
      note: "Requirements and gaps checked deterministically in your browser."
    },
    {
      id: "prov-ai",
      sourceLabel: "Found by AI, verified by rules",
      count: aiItemCount,
      note: "AI candidates whose verbatim quotes matched your source text."
    }
  ];

  const subTabs: TabOption<FinalSubTabId>[] = [
    { id: "final-brief", label: "Brief", count: briefSections.length },
    { id: "final-deliverables", label: "Deliverables", count: totalDeliverables },
    { id: "final-questions", label: "Questions", count: questions.length },
    { id: "final-evidence", label: "Evidence summary" },
    {
      id: "final-unresolved",
      label: "Unresolved",
      count: stats.unresolved.length + stats.exclusions.length
    }
  ];

  const plainQuestionsPreview = generatePlainQuestionsMessage(greeting, questions);

  return (
    <div className="br-screen-stack">
      <Card
        title="Final review"
        description={`${stats.confirmed} confirmed, ${stats.unclear} unclear, ${stats.missing} missing.`}
        headingId="final-review-heading"
        actions={
          <div className="br-start-actions">
            <Button variant="secondary" icon="arrowLeft" onClick={onReturnToEditing}>
              Return to editing
            </Button>
            <Button variant="primary" icon="download" onClick={() => onJumpTab("export")}>
              Go to Export
            </Button>
          </div>
        }
      >
        <div className="item-badges" aria-label="Session totals and provenance overview">
          <StatusBadge tone="confirmed" icon="check">
            {stats.confirmed} Confirmed
          </StatusBadge>
          <StatusBadge tone="unclear" icon="question">
            {stats.unclear} Unclear
          </StatusBadge>
          <StatusBadge tone="missing" icon="dashedCircle">
            {stats.missing} Missing
          </StatusBadge>
          <StatusBadge tone="exclusion" icon="slash">
            {stats.exclusions.length} Exclusions
          </StatusBadge>
          <ProvenanceChip kind="client_request" />
          <StatusBadge tone="neutral">History edits: {history.length}</StatusBadge>
        </div>

        <Tabs
          options={subTabs}
          activeId={subTab}
          onChange={setSubTab}
          ariaLabel="Final review tabs"
        />
      </Card>

      {subTab === "final-brief" && (
        <div id="panel-final-brief" role="tabpanel" aria-labelledby="tab-final-brief">
          <Card
            title="Draft brief summary"
            description="Built strictly from confirmed details. Unresolved decisions stay To be confirmed."
            headingId="final-brief-heading"
            actions={
              <Button variant="secondary" size="sm" onClick={() => onJumpTab("brief")}>
                Edit draft brief
              </Button>
            }
          >
            <div className="br-brief-preview-paper">
              <p className="br-brief-preview-meta">{briefDoc.header}</p>
              <p className="br-field-hint">{briefDoc.sourceLine}</p>
              <dl className="br-brief-preview-list">
                {briefSections.map((section) => {
                  const text = section.customValue ?? section.generatedValue;
                  return (
                    <div key={section.id} className="br-brief-preview-row">
                      <dt className="br-brief-preview-term">
                        <span>{section.label}</span>
                        <ProvenanceChip kind={section.provenance} />
                      </dt>
                      <dd className="br-brief-preview-val">{text}</dd>
                    </div>
                  );
                })}
              </dl>
            </div>
          </Card>
        </div>
      )}

      {subTab === "final-deliverables" && (
        <div
          id="panel-final-deliverables"
          role="tabpanel"
          aria-labelledby="tab-final-deliverables"
        >
          <Card
            title="Deliverables review"
            description="Confirmed deliverables and features alongside explicit Not included items."
            headingId="final-deliverables-heading"
            actions={
              <div className="br-start-actions">
                <StatusBadge tone="neutral" icon="listChecks">
                  {tickedDeliverables} of {totalDeliverables} ticked
                </StatusBadge>
                <Button variant="secondary" size="sm" onClick={() => onJumpTab("checklist")}>
                  Edit deliverables
                </Button>
              </div>
            }
          >
            {totalDeliverables === 0 ? (
              <EmptyState
                title="No confirmed deliverables listed"
                body="Confirm a project deliverable or add custom deliverables in Deliverables."
              />
            ) : (
              <ul className="checklist-items">
                {checklist.items.map((row) => (
                  <li key={row.id} className="checklist-row">
                    <StatusBadge tone={row.checked ? "confirmed" : "neutral"} icon="check">
                      {row.checked ? "Ticked" : "Not ticked"}
                    </StatusBadge>
                    <span className="checklist-text-input">{row.text}</span>
                    <ProvenanceChip kind={row.origin} />
                  </li>
                ))}
                {customDeliverables.map((row) => (
                  <li key={row.id} className="checklist-row">
                    <StatusBadge tone={row.checked ? "confirmed" : "neutral"} icon="check">
                      {row.checked ? "Ticked" : "Not ticked"}
                    </StatusBadge>
                    <span className="checklist-text-input">{row.text}</span>
                    <ProvenanceChip kind="user_edit" />
                  </li>
                ))}
              </ul>
            )}

            {checklist.notIncluded.length > 0 && (
              <div className="br-deliverables-group">
                <h3 className="group-heading">Not included</h3>
                <ul className="plain-list">
                  {checklist.notIncluded.map((excl) => (
                    <li key={excl.id}>
                      {excl.text} ({getOriginLabel(excl.origin)})
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
        </div>
      )}

      {subTab === "final-questions" && (
        <div id="panel-final-questions" role="tabpanel" aria-labelledby="tab-final-questions">
          <Card
            title="Questions for client"
            description="Priority-ordered open questions plus plain-text client message."
            headingId="final-questions-heading"
            actions={
              <div className="br-start-actions">
                <StatusBadge tone="neutral" icon="message">
                  Answered: {answeredRecords.length}
                </StatusBadge>
                <Button variant="secondary" size="sm" onClick={() => onJumpTab("questions")}>
                  Edit questions
                </Button>
              </div>
            }
          >
            {questions.length === 0 ? (
              <EmptyState
                title="No open clarification questions"
                body="All detected items are settled or no questions are queued in this session."
              />
            ) : (
              <>
                <ol className="question-items">
                  {questions.map((q) => (
                    <li key={q.id} className="question-row">
                      <div className="question-header-row">
                        <div className="item-badges">
                          <strong>
                            {q.id} ({q.decision})
                          </strong>
                          {q.isCustom && <ProvenanceChip kind="user_edit" />}
                          {q.riskLevel && <RiskBadge level={q.riskLevel} />}
                        </div>
                        <StatusBadge tone={q.includedInMessage === false ? "neutral" : "accent"}>
                          {q.includedInMessage === false ? "Excluded from message" : "Included in message"}
                        </StatusBadge>
                      </div>
                      <p className="br-panel-copy">{q.text}</p>
                    </li>
                  ))}
                </ol>
                <div className="br-deliverables-group">
                  <h3 className="group-heading">Plain-text message</h3>
                  <pre className="br-message-preview-box">{plainQuestionsPreview}</pre>
                </div>
              </>
            )}
          </Card>
        </div>
      )}

      {subTab === "final-evidence" && (
        <div id="panel-final-evidence" role="tabpanel" aria-labelledby="tab-final-evidence">
          <Card
            title="Evidence and provenance audit"
            description="Shows where items originated and how quotes were verified against source wording."
            headingId="final-evidence-heading"
            actions={
              <div className="br-start-actions">
                <Button variant="secondary" size="sm" icon="eye" onClick={() => onJumpTab("evidence")}>
                  Open Evidence review
                </Button>
                <Button variant="quiet" size="sm" onClick={() => onJumpTab("requirements")}>
                  Open Requirement review
                </Button>
              </div>
            }
          >
            <div className="item-badges">
              <StatusBadge tone="confirmed" icon="check">
                Quotes found in original text: {result.checks.quotesFound} of{" "}
                {result.checks.quotesTotal}
              </StatusBadge>
              <StatusBadge tone="neutral">Quotes downgraded: {result.checks.downgraded}</StatusBadge>
              <StatusBadge tone="neutral">
                AI candidates rejected (quote not found): {result.checks.rejectedCandidates}
              </StatusBadge>
              <StatusBadge tone="neutral">Source texts in session: {result.texts.length}</StatusBadge>
            </div>

            <Table
              caption="Provenance counts across active session items"
              columns={[
                { key: "source", label: "Provenance source" },
                { key: "count", label: "Count" },
                { key: "note", label: "Notes" }
              ]}
              rows={provenanceRows}
              getRowKey={(row) => row.id}
              renderCells={(row) => [
                <strong key={`${row.id}-src`}>{row.sourceLabel}</strong>,
                row.count,
                row.note
              ]}
              renderMobileCard={(row) => (
                <div className="br-mobile-review-card">
                  <div className="item-top-row">
                    <strong>{row.sourceLabel}</strong>
                    <StatusBadge tone="neutral">{row.count}</StatusBadge>
                  </div>
                  <p className="br-panel-copy">{row.note}</p>
                </div>
              )}
            />
          </Card>
        </div>
      )}

      {subTab === "final-unresolved" && (
        <div id="panel-final-unresolved" role="tabpanel" aria-labelledby="tab-final-unresolved">
          <div className="br-screen-stack">
            <Card
              title="Unresolved decisions and unclear items"
              description="Decisions left open or unclear before writing a formal agreement."
              headingId="final-unresolved-heading"
              actions={
                <div className="br-start-actions">
                  <Button variant="secondary" size="sm" onClick={() => onJumpTab("unclear")}>
                    Open Unclear
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => onJumpTab("missing")}>
                    Open Missing
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => onJumpTab("exclusions")}>
                    Open Exclusions
                  </Button>
                </div>
              }
            >
              {stats.unresolved.length === 0 && stats.exclusions.length === 0 ? (
                <EmptyState
                  title="No unresolved items or exclusions"
                  body="No Unclear, Missing, or Exclusion entries remain active in this session."
                />
              ) : (
                <ul className="group-cards">
                  {stats.unresolved.map((item) => {
                    const isMissing = item.label === "missing";
                    const contradictionSides = isContradictionItem(item)
                      ? extractContradictionQuotes(item, result.originalText, result.texts)
                      : [];
                    return (
                      <li key={item.id}>
                        <Card ariaLabel={item.title}>
                          <div className="item-top-row">
                            <div className="item-badges">
                              <StatusBadge
                                tone={isMissing ? "missing" : "unclear"}
                                icon={isMissing ? "dashedCircle" : "question"}
                              >
                                {isMissing ? "Missing" : "Unclear"}
                              </StatusBadge>
                              <span className="decision-tag">{item.decision}</span>
                              {item.risk && (
                                <RiskBadge level={item.risk.level} setByUser={item.risk.setByUser} />
                              )}
                            </div>
                            <ProvenanceChip kind={item.origin} />
                          </div>

                          <h3 className="item-title">{item.title}</h3>

                          {isMissing ? (
                            <p className="item-missing-note">Not mentioned in the request.</p>
                          ) : contradictionSides.length >= 2 ? (
                            <div className="br-contradiction-pair">
                              <QuoteBlock label="First statement" quote={contradictionSides[0].quote} />
                              <QuoteBlock label="Conflicting statement" quote={contradictionSides[1].quote} />
                            </div>
                          ) : (
                            item.quote && <QuoteBlock label="Quote" quote={item.quote} />
                          )}

                          <p className="item-reason">{item.reason}</p>

                          <div className="item-actions">
                            <Button
                              variant="quiet"
                              size="sm"
                              icon="eye"
                              onClick={() => onInspectItem(item.id)}
                            >
                              Inspect item
                            </Button>
                          </div>
                        </Card>
                      </li>
                    );
                  })}

                  {stats.exclusions.map((item) => (
                    <li key={item.id}>
                      <Card ariaLabel={item.title}>
                        <div className="item-top-row">
                          <div className="item-badges">
                            <StatusBadge tone="exclusion" icon="slash">
                              Exclusion
                            </StatusBadge>
                            <span className="decision-tag">{item.decision}</span>
                          </div>
                          <ProvenanceChip kind={item.origin} />
                        </div>
                        <h3 className="item-title">{item.title}</h3>
                        {item.quote && <QuoteBlock label="Excluded wording" quote={item.quote} />}
                        <p className="item-reason">{item.reason}</p>
                      </Card>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
