import { QUESTION_GREETING } from "../data/questionTemplates";
import type {
  AnalysisResult,
  ChangeFinding,
  DecisionId,
  Item,
  Origin,
  Question
} from "./types";

export const UNRESOLVED_VALUE = "To be confirmed";
export const NO_EXCLUSIONS_VALUE = "None stated";

// DECISION NEEDED: How user-edited Confirmed values appear in the brief and checklist.
// Default chosen per Section 8 & team review: include user-edited Confirmed values
// and mark them with "(set by you)".
export const USER_EDIT_TAG = "(set by you)";
export const CLIENT_REPLY_TAG = "(From client reply)";
export const CLIENT_FOLLOWUP_TAG = "(Changed after baseline)";
export const AI_SUGGESTION_BRIEF_TAG = "(set by you, from an AI suggestion)";

export function getOriginLabel(origin: Origin): string {
  switch (origin) {
    case "user_edit":
      return "Set by you";
    case "client_reply":
      return "From client reply";
    case "client_followup":
      return "Changed after baseline";
    case "ai_suggestion":
      return "AI suggestion, accepted by you";
    case "client_request":
      return "From client request";
  }
}

export interface BriefField {
  key: string;
  label: string;
  decision: DecisionId | "EXCLUSIONS";
  value: string;
  confirmed: boolean;
  hasUserEdit: boolean;
}

export interface BriefDocument {
  header: string;
  sourceLine: string;
  fields: BriefField[];
  unclearItems: Array<{
    id: string;
    quote: string;
    reason: string;
    origin: Origin;
  }>;
  changesSinceBaseline: Array<{
    id: string;
    decision: string;
    title: string;
    quote: string | null;
  }>;
  acceptedAiSuggestions?: Array<{
    id: string;
    decision: string;
    title: string;
    reason: string;
  }>;
}

export interface ChecklistItem {
  id: string;
  decision: DecisionId;
  text: string;
  checked: boolean;
  origin: Origin;
}

export interface ChecklistDocument {
  items: ChecklistItem[];
  notIncluded: Array<{
    id: string;
    text: string;
    origin: Origin;
  }>;
  toBeConfirmed: string[];
}

interface BriefFieldSpec {
  key: string;
  label: string;
  decision: DecisionId;
}

// Section 10 brief field order (Excluded is placed right after Features).
const BRIEF_FIELDS_BEFORE_EXCLUDED: BriefFieldSpec[] = [
  { key: "project", label: "Project", decision: "DELIVERABLE" },
  { key: "features", label: "Features", decision: "FEATURES" }
];

const BRIEF_FIELDS_AFTER_EXCLUDED: BriefFieldSpec[] = [
  { key: "pages", label: "Pages", decision: "PAGES" },
  { key: "visualStyle", label: "Visual style", decision: "STYLE" },
  { key: "launchDate", label: "Launch date", decision: "DEADLINE" },
  { key: "budget", label: "Budget", decision: "BUDGET" },
  { key: "contentSupplier", label: "Content supplier", decision: "CONTENT" },
  { key: "revisions", label: "Revisions", decision: "REVISIONS" },
  { key: "definitionOfDone", label: "Definition of done", decision: "DONE" }
];

const DECISION_DISPLAY_NAMES: Record<DecisionId, string> = {
  DELIVERABLE: "Project",
  PAGES: "Pages",
  FEATURES: "Features",
  CONTENT: "Content supplier",
  STYLE: "Visual style",
  DEADLINE: "Launch date",
  BUDGET: "Budget",
  REVISIONS: "Revisions",
  DONE: "Definition of done"
};

function formatConfirmedItemValue(item: Item): string {
  const baseValue =
    item.origin === "user_edit" && item.category === "gap" && item.note.trim().length > 0
      ? item.note.trim()
      : item.title;

  if (item.origin === "user_edit") {
    return `${baseValue} ${USER_EDIT_TAG}`;
  }
  if (item.origin === "client_reply") {
    return `${baseValue} ${CLIENT_REPLY_TAG}`;
  }
  if (item.origin === "client_followup") {
    return `${baseValue} ${CLIENT_FOLLOWUP_TAG}`;
  }
  return baseValue;
}

function buildDecisionField(spec: BriefFieldSpec, activeItems: Item[]): BriefField {
  // Strictly allow Confirmed, non-exclusion, non-ai_suggestion items only (Section 10 / Safety S2 / I10).
  const confirmedItems = activeItems.filter(
    (item) =>
      item.decision === spec.decision &&
      item.label === "confirmed" &&
      !item.isExclusion &&
      item.origin !== "ai_suggestion"
  );

  if (confirmedItems.length === 0) {
    return {
      key: spec.key,
      label: spec.label,
      decision: spec.decision,
      value: UNRESOLVED_VALUE,
      confirmed: false,
      hasUserEdit: false
    };
  }

  return {
    key: spec.key,
    label: spec.label,
    decision: spec.decision,
    value: confirmedItems.map(formatConfirmedItemValue).join(", "),
    confirmed: true,
    hasUserEdit: confirmedItems.some((item) => item.origin === "user_edit")
  };
}

function buildExcludedField(activeItems: Item[]): BriefField {
  const exclusions = activeItems.filter(
    (item) =>
      item.label === "confirmed" &&
      item.isExclusion &&
      item.origin !== "ai_suggestion"
  );

  if (exclusions.length === 0) {
    return {
      key: "excluded",
      label: "Excluded",
      decision: "EXCLUSIONS",
      value: NO_EXCLUSIONS_VALUE,
      confirmed: false,
      hasUserEdit: false
    };
  }

  return {
    key: "excluded",
    label: "Excluded",
    decision: "EXCLUSIONS",
    value: exclusions.map(formatConfirmedItemValue).join(", "),
    confirmed: true,
    hasUserEdit: exclusions.some((item) => item.origin === "user_edit")
  };
}

/**
 * Builds the structured draft brief from Confirmed items only (Section 10).
 * Every unresolved field is set to exactly "To be confirmed".
 * Optional `acceptedFindings` filters strictly to `status === "accepted"` and confirmed items.
 */
export function buildBriefDocument(
  result: AnalysisResult,
  acceptedFindings?: ChangeFinding[]
): BriefDocument {
  const activeItems = result.items.filter((item) => !item.dismissed);

  const fields: BriefField[] = [
    ...BRIEF_FIELDS_BEFORE_EXCLUDED.map((spec) => buildDecisionField(spec, activeItems)),
    buildExcludedField(activeItems),
    ...BRIEF_FIELDS_AFTER_EXCLUDED.map((spec) => buildDecisionField(spec, activeItems))
  ];

  const unclearItems = activeItems
    .filter((item) => item.label === "unclear" && item.origin !== "ai_suggestion")
    .map((item) => ({
      id: item.id,
      quote: item.quote ?? item.title,
      reason: item.reason,
      origin: item.origin
    }));

  const acceptedAiSuggestions = activeItems
    .filter((item) => item.origin === "ai_suggestion")
    .map((item) => ({
      id: item.id,
      decision: DECISION_DISPLAY_NAMES[item.decision],
      title: item.title,
      reason: item.reason
    }));

  // Only confirmed changes sourced from accepted follow-up messages appear under Changes since baseline (S2).
  const acceptedFollowupItems = activeItems.filter(
    (item) => item.origin === "client_followup" && item.label === "confirmed"
  );
  const changesSinceBaseline =
    acceptedFindings !== undefined
      ? acceptedFindings
          .filter((f) => f.status === "accepted" && f.newItem.label === "confirmed")
          .map((f) => ({
            id: f.id,
            decision: DECISION_DISPLAY_NAMES[f.newItem.decision],
            title: f.newItem.title,
            quote: f.newItem.quote
          }))
      : acceptedFollowupItems.map((item) => ({
          id: item.id,
          decision: DECISION_DISPLAY_NAMES[item.decision],
          title: item.title,
          quote: item.quote
        }));

  const hasReply = activeItems.some((item) => item.origin === "client_reply");
  const hasFollowup = activeItems.some((item) => item.origin === "client_followup");
  const sourceParts = ["pasted client request"];
  if (hasReply) {
    sourceParts.push("accepted client replies");
  }
  if (hasFollowup) {
    sourceParts.push("accepted follow-up changes");
  }

  return {
    header: "PROJECT BRIEF (working draft, not a contract)",
    sourceLine: `Source: ${sourceParts.join(", ")}`,
    fields,
    unclearItems,
    changesSinceBaseline,
    acceptedAiSuggestions
  };
}

/**
 * Formats the draft brief as clean, copy-ready plain text (Section 10).
 */
export function buildBriefText(
  result: AnalysisResult,
  acceptedFindings?: ChangeFinding[]
): string {
  const doc = buildBriefDocument(result, acceptedFindings);
  const lines: string[] = [doc.header, doc.sourceLine, ""];

  for (const field of doc.fields) {
    const paddedLabel = `${field.label}:`.padEnd(20, " ");
    lines.push(`${paddedLabel}${field.value}`);
  }

  if (doc.changesSinceBaseline.length > 0) {
    lines.push("");
    lines.push("Changes since baseline:");
    for (const change of doc.changesSinceBaseline) {
      lines.push(
        `- ${change.decision}: ${change.title}${change.quote ? ` (Quote: "${change.quote}")` : ""}`
      );
    }
  }

  lines.push("");
  lines.push("Client wording still unclear:");

  if (doc.unclearItems.length === 0) {
    lines.push("- None");
  } else {
    for (const item of doc.unclearItems) {
      const originTag =
        item.origin === "user_edit"
          ? ` ${USER_EDIT_TAG}`
          : item.origin === "client_reply"
            ? ` ${CLIENT_REPLY_TAG}`
            : item.origin === "client_followup"
              ? ` ${CLIENT_FOLLOWUP_TAG}`
              : "";
      lines.push(`- "${item.quote}" (${item.reason})${originTag}`);
    }
  }

  if (doc.acceptedAiSuggestions && doc.acceptedAiSuggestions.length > 0) {
    lines.push("");
    lines.push("AI suggestions you accepted:");
    for (const suggestion of doc.acceptedAiSuggestions) {
      lines.push(
        `- ${suggestion.decision}: ${suggestion.title} ${AI_SUGGESTION_BRIEF_TAG}`
      );
    }
  }

  return lines.join("\n");
}

/**
 * Builds the checklist structure (Section 10):
 * - Checkboxes ONLY for Confirmed deliverables and Confirmed features.
 * - Confirmed exclusions go under "Not included" with NO checkbox.
 * - Unclear or Missing decisions go under "toBeConfirmed" with NO checkbox.
 */
export function buildChecklist(result: AnalysisResult): ChecklistDocument {
  const activeItems = result.items.filter((item) => !item.dismissed);

  const checklistItems: ChecklistItem[] = activeItems
    .filter(
      (item) =>
        item.label === "confirmed" &&
        !item.isExclusion &&
        (item.decision === "DELIVERABLE" || item.decision === "FEATURES")
    )
    .map((item) => ({
      id: item.id,
      decision: item.decision,
      text: formatConfirmedItemValue(item),
      checked: false,
      origin: item.origin
    }));

  const notIncluded = activeItems
    .filter((item) => item.label === "confirmed" && item.isExclusion)
    .map((item) => ({
      id: item.id,
      text: formatConfirmedItemValue(item),
      origin: item.origin
    }));

  const allDecisions: DecisionId[] = [
    "DELIVERABLE",
    "PAGES",
    "FEATURES",
    "CONTENT",
    "STYLE",
    "DEADLINE",
    "BUDGET",
    "REVISIONS",
    "DONE"
  ];

  const toBeConfirmed: string[] = [];
  for (const decision of allDecisions) {
    const forDecision = activeItems.filter((item) => item.decision === decision);
    const hasConfirmed = forDecision.some(
      (item) => item.label === "confirmed" && !item.isExclusion
    );
    const hasUnresolved = forDecision.some(
      (item) => item.label === "unclear" || item.label === "missing"
    );

    if (hasUnresolved || !hasConfirmed) {
      // Skip decisions covered solely by explicit confirmed exclusions when not missing.
      const onlyExclusions =
        forDecision.length > 0 &&
        forDecision.every((item) => item.label === "confirmed" && item.isExclusion);
      if (!onlyExclusions) {
        toBeConfirmed.push(DECISION_DISPLAY_NAMES[decision]);
      }
    }
  }

  return {
    items: checklistItems,
    notIncluded,
    toBeConfirmed
  };
}

/**
 * Formats the checklist as copy-ready plain text.
 * Exclusions and unresolved decisions never get a checkbox.
 */
export function buildChecklistText(checklist: ChecklistDocument): string {
  const lines: string[] = ["DELIVERABLES CHECKLIST", ""];

  if (checklist.items.length === 0) {
    lines.push("No confirmed deliverables or features yet.");
  } else {
    for (const item of checklist.items) {
      const box = item.checked ? "[x]" : "[ ]";
      lines.push(`${box} ${item.text}`);
    }
  }

  lines.push("");
  lines.push("Not included:");
  if (checklist.notIncluded.length === 0) {
    lines.push("- None stated");
  } else {
    for (const entry of checklist.notIncluded) {
      lines.push(`- ${entry.text}`);
    }
  }

  lines.push("");
  lines.push(
    `To be confirmed: ${
      checklist.toBeConfirmed.length > 0 ? checklist.toBeConfirmed.join(", ") : "None"
    }`
  );

  return lines.join("\n");
}

/**
 * Formats the copy-ready client questions block with the editable greeting (Section 10).
 */
export function buildQuestionsText(
  questions: Question[],
  greeting: string = QUESTION_GREETING
): string {
  const trimmedGreeting = greeting.trim().length > 0 ? greeting.trim() : QUESTION_GREETING;
  if (questions.length === 0) {
    return trimmedGreeting;
  }

  const numbered = questions.map((q, index) => `${index + 1}. ${q.text}`);
  return `${trimmedGreeting}\n\n${numbered.join("\n")}`;
}

/**
 * Combines brief, checklist, and questions into a single copy-ready plain-text bundle.
 */
export function buildFullOutputText(
  result: AnalysisResult,
  questions: Question[] = result.questions,
  greeting: string = QUESTION_GREETING
): string {
  const briefText = buildBriefText(result);
  const checklistText = buildChecklistText(buildChecklist(result));
  const questionsText = buildQuestionsText(questions, greeting);
  return `${briefText}\n\n---\n\n${checklistText}\n\n---\n\n${questionsText}`;
}
