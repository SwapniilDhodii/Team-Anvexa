import type { DecisionId, Item } from "./types";

const ALL_DECISIONS: DecisionId[] = [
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

const MISSING_TITLES: Record<DecisionId, string> = {
  DELIVERABLE: "Project deliverable",
  PAGES: "Pages",
  FEATURES: "Features",
  CONTENT: "Content supplier",
  STYLE: "Visual style",
  DEADLINE: "Deadline",
  BUDGET: "Budget",
  REVISIONS: "Revisions",
  DONE: "Definition of done"
};

/**
 * Adds a Missing item (quote = null, spans = []) for each of the 9 DecisionIds
 * that has no extracted item yet (Section 9.8).
 */
export function addMissingDecisions(items: Item[]): Item[] {
  const presentDecisions = new Set<DecisionId>(items.map((item) => item.decision));
  const result = [...items];
  let nextIndex = items.length + 1;

  for (const decision of ALL_DECISIONS) {
    if (presentDecisions.has(decision)) {
      continue;
    }

    const reason =
      decision === "DELIVERABLE"
        ? "Not mentioned in the request. No website-type deliverable recognised; BriefReady is built for website requests."
        : "Not mentioned in the request.";

    result.push({
      id: `I${nextIndex}`,
      decision,
      category: "gap",
      label: "missing",
      isExclusion: false,
      title: MISSING_TITLES[decision],
      quote: null,
      spans: [],
      reason,
      flags: [],
      followUp: null,
      origin: "client_request",
      source: "rules",
      aiNote: null,
      note: "",
      dismissed: false,
      risk: null
    });
    nextIndex += 1;
  }

  return result;
}
