import {
  CONDITIONAL_QUESTION_TEMPLATE,
  CONTRADICTION_QUESTION_TEMPLATE,
  MAX_QUESTIONS,
  QUESTION_ORDER,
  QUESTION_TEMPLATES,
  QUOTE_PREFIX_TEMPLATE
} from "../data/questionTemplates";
import type { DecisionId, Item, Question } from "./types";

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

/**
 * Generates up to 7 prioritised client questions in the fixed Section 9.9 order
 * (never a Guess-Risk ranking). Contradiction and conditional questions follow
 * their owning decision immediately.
 */
export function buildQuestions(originalText: string, items: Item[]): Question[] {
  const activeItems = items.filter((item) => !item.dismissed);
  const questions: Question[] = [];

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
        questions.push({
          id: "",
          decision,
          itemId: missingItem.id,
          text: QUESTION_TEMPLATES.DELIVERABLE,
          priority: 0
        });
      } else if (!hasConfirmed && otherUnclearItems.length > 0) {
        questions.push({
          id: "",
          decision,
          itemId: otherUnclearItems[0].id,
          text: formatDecisionQuestion(decision, otherUnclearItems[0]),
          priority: 0
        });
      }
    } else {
      // For the remaining 8 decisions, ask if Missing or if Unclear without a Confirmed value.
      if (missingItem) {
        questions.push({
          id: "",
          decision,
          itemId: missingItem.id,
          text: QUESTION_TEMPLATES[decision],
          priority: 0
        });
      } else if (!hasConfirmed && otherUnclearItems.length > 0) {
        questions.push({
          id: "",
          decision,
          itemId: otherUnclearItems[0].id,
          text: formatDecisionQuestion(decision, otherUnclearItems[0]),
          priority: 0
        });
      }
    }

    // Contradiction and conditional questions go immediately after their decision.
    for (const item of contradictionItems) {
      questions.push({
        id: "",
        decision,
        itemId: item.id,
        text: formatContradictionQuestion(originalText, item),
        priority: 0
      });
    }

    for (const item of conditionalItems) {
      questions.push({
        id: "",
        decision,
        itemId: item.id,
        text: formatConditionalQuestion(item),
        priority: 0
      });
    }
  }

  return questions.slice(0, MAX_QUESTIONS).map((q, index) => ({
    ...q,
    id: `Q${index + 1}`,
    priority: index + 1
  }));
}
