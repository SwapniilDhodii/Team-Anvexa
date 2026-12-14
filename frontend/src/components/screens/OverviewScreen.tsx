import type { AnalysisMode, Item } from "../../engine/types";
import { GUESS_RISK_HELP_TEXT, RISK_LABELS, RISK_SORT_WEIGHT } from "../../data/riskRules";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { EmptyState } from "../ui/EmptyState";
import { Icon } from "../ui/Icon";
import { Notice } from "../ui/Notice";
import { RiskBadge } from "../ui/RiskBadge";
import { StatusBadge } from "../ui/StatusBadge";

export type OverviewRequirementFilter = "all" | "confirmed" | "unclear" | "missing";

interface OverviewScreenProps {
  mode: AnalysisMode;
  confirmed: number;
  unclear: number;
  missing: number;
  exclusionCount: number;
  contradictionCount: number;
  quotesFound: number;
  quotesTotal: number;
  rejectedCandidates: number;
  notices?: string[];
  items: Item[];
  onOpenRequirements: (filter: OverviewRequirementFilter) => void;
  onOpenRisk?: () => void;
  onInspectEvidence: (itemId: string) => void;
  onStartNewAnalysis: () => void;
  hideModeBadge?: boolean;
}

const MAX_OVERVIEW_LIST = 5;

/**
 * Overview (`Panel 8` + `S4`): Three centered-numeral count tiles (Confirmed / Unclear / Missing),
 * two-column Confirmed Requirements (left) and Unclear Requirements (right) with "View all" links,
 * Risk summary bar with direct link to Risk screen, quote-check verification, and rejected AI line.
 */
export function OverviewScreen({
  mode,
  confirmed,
  unclear,
  missing,
  exclusionCount,
  contradictionCount,
  quotesFound,
  quotesTotal,
  rejectedCandidates,
  notices = [],
  items,
  onOpenRequirements,
  onOpenRisk,
  onInspectEvidence,
  onStartNewAnalysis,
  hideModeBadge = false
}: OverviewScreenProps) {
  const activeItems = items.filter((item) => !item.dismissed);

  if (activeItems.length === 0) {
    return (
      <EmptyState
        title="Nothing in overview yet"
        body="Nothing here yet. Paste a client message to start."
        action={
          <Button variant="primary" icon="plus" onClick={onStartNewAnalysis}>
            New Analysis
          </Button>
        }
      />
    );
  }

  const topConfirmed = activeItems
    .filter((item) => item.label === "confirmed")
    .slice(0, MAX_OVERVIEW_LIST);

  const unresolved = activeItems.filter(
    (item) => item.label !== "confirmed" && item.risk !== null
  );
  const highRiskCount = unresolved.filter((item) => item.risk?.level === "high").length;
  const mediumRiskCount = unresolved.filter((item) => item.risk?.level === "medium").length;
  const lowRiskCount = unresolved.filter((item) => item.risk?.level === "low").length;

  const topUnclear = [...activeItems.filter((item) => item.label === "unclear")]
    .sort((a, b) => {
      const wa = a.risk ? RISK_SORT_WEIGHT[a.risk.level] : 3;
      const wb = b.risk ? RISK_SORT_WEIGHT[b.risk.level] : 3;
      return wa - wb;
    })
    .slice(0, MAX_OVERVIEW_LIST);

  const modeLabel =
    mode === "ai_assisted"
      ? "AI-assisted extraction, rule-checked evidence"
      : "Rules-only check (AI unavailable)";

  return (
    <div className="br-screen-stack">
      <Card
        title="Summary"
        description="Real counts from this session. Select any card to filter matching requirements."
        headingId="overview-heading"
        actions={
          !hideModeBadge ? (
            <StatusBadge
              tone={mode === "ai_assisted" ? "accent" : "neutral"}
              icon={mode === "ai_assisted" ? "shield" : "fileText"}
            >
              {modeLabel}
            </StatusBadge>
          ) : undefined
        }
      >
        <div className="br-overview-tiles" role="group" aria-label="Requirement count filters">
          <button
            type="button"
            className="br-overview-tile br-tile-confirmed"
            onClick={() => onOpenRequirements("confirmed")}
          >
            <span className="br-overview-numeral">{confirmed}</span>
            <StatusBadge status="confirmed" />
            <span className="br-tile-action-hint">Open Confirmed</span>
          </button>

          <button
            type="button"
            className="br-overview-tile br-tile-unclear"
            onClick={() => onOpenRequirements("unclear")}
          >
            <span className="br-overview-numeral">{unclear}</span>
            <StatusBadge status="unclear" />
            <span className="br-tile-action-hint">Open Unclear</span>
          </button>

          <button
            type="button"
            className="br-overview-tile br-tile-missing"
            onClick={() => onOpenRequirements("missing")}
          >
            <span className="br-overview-numeral">{missing}</span>
            <StatusBadge status="missing" />
            <span className="br-tile-action-hint">Open Missing</span>
          </button>
        </div>

        <div className="quote-checks-meta">
          <p className="quote-check-line">
            Quotes found in original text: {quotesFound} of {quotesTotal}
            {exclusionCount > 0 || contradictionCount > 0
              ? ` · Exclusions (${exclusionCount}) / Contradictions (${contradictionCount})`
              : ""}
          </p>

          {rejectedCandidates > 0 && (
            <p className="quote-check-line">
              {rejectedCandidates} AI suggestions were rejected because their quote was not found in
              your text
            </p>
          )}
        </div>
      </Card>

      {notices.length > 0 && (
        <div className="br-banner-stack" aria-label="Analysis notices">
          {notices.map((notice) => (
            <Notice key={notice} tone="info" message={notice} />
          ))}
        </div>
      )}

      <div className="br-overview-lists-grid">
        <Card
          title="Confirmed Requirements"
          description="Items backed by verbatim quotes or explicit exclusions."
          headingId="overview-confirmed-heading"
          actions={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onOpenRequirements("confirmed")}
            >
              View all
            </Button>
          }
        >
          {topConfirmed.length === 0 ? (
            <EmptyState
              title="No confirmed items yet"
              body="Review unclear wording or add confirmed client replies to populate this list."
              icon="question"
            />
          ) : (
            <ul className="br-needs-review-list">
              {topConfirmed.map((item) => (
                <li key={item.id} className="br-overview-row">
                  <div className="br-overview-row-main">
                    <div className="item-badges">
                      <span className="br-check-circle-badge" aria-hidden="true">
                        <Icon name="check" size={13} />
                      </span>
                      <span className="decision-tag">{item.decision}</span>
                      {item.isExclusion && <StatusBadge status="exclusion" />}
                    </div>
                    <strong className="br-overview-item-title">{item.title}</strong>
                    {item.quote && <p className="br-field-hint">&ldquo;{item.quote}&rdquo;</p>}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon="eye"
                    onClick={() => onInspectEvidence(item.id)}
                  >
                    Inspect
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          title="Unclear Requirements"
          description="Wording that needs clarification before committing to scope."
          headingId="overview-unclear-heading"
          actions={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onOpenRequirements("unclear")}
            >
              View all
            </Button>
          }
        >
          {topUnclear.length === 0 ? (
            <EmptyState
              title="No unclear items found"
              body="No ambiguous or conditional phrases remain active in this session."
              icon="check"
            />
          ) : (
            <ul className="br-needs-review-list">
              {topUnclear.map((item) => (
                <li key={item.id} className="br-overview-row">
                  <div className="br-overview-row-main">
                    <div className="item-badges">
                      <span className="decision-tag">{item.decision}</span>
                      {item.risk && (
                        <RiskBadge level={item.risk.level} setByUser={item.risk.setByUser} />
                      )}
                    </div>
                    <strong className="br-overview-item-title">{item.title}</strong>
                    {item.quote && <p className="br-field-hint">&ldquo;{item.quote}&rdquo;</p>}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon="eye"
                    onClick={() => onInspectEvidence(item.id)}
                  >
                    Inspect
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="br-overview-risk-bar" aria-label="Guess risk summary">
        <div className="br-screen-stack">
          <div className="item-badges">
            <StatusBadge tone="risk-high" icon="riskHigh">
              {highRiskCount} {RISK_LABELS.high}
            </StatusBadge>
            <StatusBadge tone="risk-medium" icon="riskMedium">
              {mediumRiskCount} {RISK_LABELS.medium}
            </StatusBadge>
            <StatusBadge tone="risk-low" icon="riskLow">
              {lowRiskCount} {RISK_LABELS.low}
            </StatusBadge>
          </div>
          <p className="br-field-hint">{GUESS_RISK_HELP_TEXT}</p>
        </div>

        {onOpenRisk && (
          <Button variant="secondary" size="sm" icon="shield" onClick={onOpenRisk}>
            Open Risk review
          </Button>
        )}
      </div>
    </div>
  );
}
