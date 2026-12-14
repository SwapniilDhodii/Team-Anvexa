import {
  CONDITIONAL_QUESTION_TEMPLATE,
  CONTRADICTION_QUESTION_TEMPLATE,
  MAX_QUESTIONS,
  QUESTION_ORDER,
  QUESTION_TEMPLATES,
  QUOTE_PREFIX_TEMPLATE
} from "../data/questionTemplates";
import { compareRiskLevels, evaluateItemRisk } from "./risk";
import type { DecisionId, Item, Question, RiskLevel, RiskReason } from "./types";

interface QuestionCandidate {
  decision: DecisionId;
  itemId: string;
  text: string;
  riskLevel: RiskLevel | null;
  riskReasons: RiskReason[];
  baseIndex: number;
}

function formatContradictionQuestion(originalText: string, item: Item): string {
  const spanA = item.spans[0];
  const spanB = item.spans[1];
  const quoteA = spanA ? originalText.slice(spanA.start, spanA.end) : item.quote ?? "";
  const quoteB = spanB ? originalText.slice(spanB.start, spanB.end) : "";

  return CONTRADICTION_QUESTION_TEMPLATE.replace("{quoteA}", quoteA).replace(
    "{quoteB}",
    quoteB
  );
}

function formatConditionalQuestion(item: Item): string {
  const quote = item.quote ?? item.title;
  return CONDITIONAL_QUESTION_TEMPLATE.replace("{quote}", quote);
}

function formatDecisionQuestion(decision: DecisionId, item: Item): string {
  const baseQuestion = QUESTION_TEMPLATES[decision];
  if (item.label === "unclear" && item.quote) {
    return `${QUOTE_PREFIX_TEMPLATE.replace("{quote}", item.quote)}${baseQuestion}`;
  }
  return baseQuestion;
}

function resolveItemRisk(item: Item): { riskLevel: RiskLevel | null; riskReasons: RiskReason[] } {
  const evaluated = item.risk ?? evaluateItemRisk(item);
  if (!evaluated) {
    return { riskLevel: null, riskReasons: [] };
  }
  return {
    riskLevel: evaluated.level,
    riskReasons: evaluated.reasons
  };
}

/**
 * Generates up to 7 prioritised client questions ranked by Guess-Risk level
 * (High -> Medium -> Low), breaking ties by the fixed Section 9.9 order (Section 5A).
 */
export function buildQuestions(originalText: string, items: Item[]): Question[] {
  const activeItems = items.filter((item) => !item.dismissed);
  const candidates: QuestionCandidate[] = [];

  function pushCandidate(decision: DecisionId, item: Item, text: string): void {
    const risk = resolveItemRisk(item);
    candidates.push({
      decision,
      itemId: item.id,
      text,
      riskLevel: risk.riskLevel,
      riskReasons: risk.riskReasons,
      baseIndex: candidates.length
    });
  }

  for (const decision of QUESTION_ORDER) {
    const decisionItems = activeItems.filter((item) => item.decision === decision);
    const hasConfirmed = decisionItems.some((item) => item.label === "confirmed");
    const missingItem = decisionItems.find((item) => item.label === "missing");
    const unclearItems = decisionItems.filter((item) => item.label === "unclear");

    const contradictionItems = unclearItems.filter((item) =>
      item.flags.some((f) => f.type === "contradiction")
    );
    const conditionalItems = unclearItems.filter(
      (item) =>
        !item.flags.some((f) => f.type === "contradiction") &&
        item.flags.some((f) => f.type === "conditional")
    );
    const otherUnclearItems = unclearItems.filter(
      (item) =>
        !item.flags.some((f) => f.type === "contradiction" || f.type === "conditional")
    );

    // DELIVERABLE asks its general question only when Missing (or Unclear with no Confirmed deliverable).
    if (decision === "DELIVERABLE") {
      if (missingItem) {
        pushCandidate(decision, missingItem, QUESTION_TEMPLATES.DELIVERABLE);
      } else if (!hasConfirmed && otherUnclearItems.length > 0) {
        const target = otherUnclearItems[0];
        pushCandidate(decision, target, formatDecisionQuestion(decision, target));
      }
    } else {
      // For the remaining 8 decisions, ask if Missing or if Unclear without a Confirmed value.
      if (missingItem) {
        pushCandidate(decision, missingItem, QUESTION_TEMPLATES[decision]);
      } else if (!hasConfirmed && otherUnclearItems.length > 0) {
        const target = otherUnclearItems[0];
        pushCandidate(decision, target, formatDecisionQuestion(decision, target));
      }
    }

    // Contradiction and conditional questions follow their owning decision before risk sort.
    for (const item of contradictionItems) {
      pushCandidate(decision, item, formatContradictionQuestion(originalText, item));
    }

    for (const item of conditionalItems) {
      pushCandidate(decision, item, formatConditionalQuestion(item));
    }
  }

  // Sort strictly by risk level (high -> medium -> low), breaking ties by original Section 9.9 order.
  candidates.sort((a, b) => {
    const riskDiff = compareRiskLevels(a.riskLevel, b.riskLevel);
    return riskDiff !== 0 ? riskDiff : a.baseIndex - b.baseIndex;
  });

  return candidates.slice(0, MAX_QUESTIONS).map((q, index) => ({
    id: `Q${index + 1}`,
    decision: q.decision,
    itemId: q.itemId,
    text: q.text,
    priority: index + 1,
    riskLevel: q.riskLevel,
    riskReasons: q.riskReasons
  }));
}
