// STARTER LIST - team must review before use.

import type { DecisionId } from "../engine/types";

// Fixed priority order (Section 9.9). This is NOT a Guess-Risk ranking.
export const QUESTION_ORDER: DecisionId[] = [
  "DELIVERABLE",
  "DEADLINE",
  "PAGES",
  "FEATURES",
  "CONTENT",
  "STYLE",
  "DONE",
  "BUDGET",
  "REVISIONS"
];

export const MAX_QUESTIONS = 7;

export const QUESTION_GREETING =
  "Hi, thanks for your request. Before I start, could you help with these points?";

export const QUESTION_TEMPLATES: Record<DecisionId, string> = {
  DELIVERABLE: "What kind of website or project would you like built?",
  DEADLINE: "By what date should the website go live?",
  PAGES: "Which pages do you need?",
  FEATURES: "What key features does the website need (for example, contact form, booking, or login)?",
  CONTENT: "Who will supply the text and images?",
  STYLE: "Can you share example websites whose style you like?",
  DONE: "How will we both know the project is finished?",
  BUDGET: "What is your budget or expected price range?",
  REVISIONS: "How many rounds of revisions should be included?"
};

export const CONTRADICTION_QUESTION_TEMPLATE =
  'You wrote "{quoteA}" and "{quoteB}". Which one applies?';

export const CONDITIONAL_QUESTION_TEMPLATE =
  'You mentioned "{quote}". Is this needed now, later, or not at all?';

export const QUOTE_PREFIX_TEMPLATE = 'You wrote "{quote}". ';
