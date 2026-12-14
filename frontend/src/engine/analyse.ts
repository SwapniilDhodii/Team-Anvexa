import { NOTICE_MESSAGES } from "../data/cueLists";
import { detectCues } from "./cues";
import { extractAll, type ExtractedCandidate } from "./extractors/index";
import { verifyItemQuoteInTexts } from "./invariants";
import { labelCandidates } from "./label";
import { applyMeaningFlags, evaluateAiCandidates, type FlaggedCandidate } from "./meaningFlags";
import { addMissingDecisions } from "./missing";
import { buildQuestions } from "./questions";
import { runQuoteCheck } from "./quoteCheck";
import { applyRiskRanking } from "./risk";
import { segmentText } from "./segment";
import type {
  AnalysisMode,
  AnalysisResult,
  Candidate,
  DecisionId,
  Item,
  Origin,
  SourceTextEntry,
  Span,
  TextId
} from "./types";
import { validateInput } from "./validate";

const VALID_DECISIONS = new Set<DecisionId>([
  "DELIVERABLE",
  "PAGES",
  "FEATURES",
  "CONTENT",
  "STYLE",
  "DEADLINE",
  "BUDGET",
  "REVISIONS",
  "DONE"
]);

function buildRequestTexts(text: string): SourceTextEntry[] {
  return [{ id: "request", label: "Client request", text }];
}

function attachOriginAndTextId(
  items: Item[],
  textId: TextId,
  origin: Origin
): Item[] {
  return items.map((item) => ({
    ...item,
    origin,
    spans:
      textId === "request"
        ? item.spans
        : item.spans.map((span) => ({ ...span, textId }))
  }));
}

function spansOverlap(a: Span, b: Span): boolean {
  return a.start < b.end && a.end > b.start;
}

function spanListsOverlap(listA: Span[], listB: Span[]): boolean {
  return listA.some((a) => listB.some((b) => spansOverlap(a, b)));
}

function buildNotices(candidates: ExtractedCandidate[], items: Item[]): string[] {
  const notices: string[] = [];

  const distinctDeliverables = new Set<string>();
  let hasUnsupportedDeliverable = false;

  for (const c of candidates) {
    if (c.decision === "DELIVERABLE" && !c.isExclusion) {
      if (c.distinctKey) {
        distinctDeliverables.add(c.distinctKey);
      }
      if (c.websiteSupported === false) {
        hasUnsupportedDeliverable = true;
      }
    }
  }

  if (distinctDeliverables.size >= 2) {
    notices.push(NOTICE_MESSAGES.multipleDeliverables);
  }
  if (hasUnsupportedDeliverable) {
    notices.push(NOTICE_MESSAGES.nonWebsiteDeliverable);
  }

  const recognizedCount = items.filter((item) => item.label !== "missing").length;
  if (recognizedCount === 0) {
    notices.push(NOTICE_MESSAGES.fewKnownTerms);
  }

  return notices;
}

function buildValidationFailureResult(text: string, message: string | null, mode: AnalysisMode): AnalysisResult {
  return {
    ok: false,
    message,
    mode,
    originalText: text,
    texts: buildRequestTexts(text),
    items: [],
    questions: [],
    checks: { quotesFound: 0, quotesTotal: 0, downgraded: 0, rejectedCandidates: 0 },
    counts: { confirmed: 0, unclear: 0, missing: 0 },
    notices: []
  };
}

function finalizeResult(
  text: string,
  mode: AnalysisMode,
  itemsWithMissing: Item[],
  rulesCandidates: ExtractedCandidate[],
  downgraded: number,
  rejectedCandidates: number
): AnalysisResult {
  const questions = buildQuestions(text, itemsWithMissing);

  // Compute counts excluding dismissed items (Section 9.10).
  const activeItems = itemsWithMissing.filter((item) => !item.dismissed);
  const counts = {
    confirmed: activeItems.filter((item) => item.label === "confirmed").length,
    unclear: activeItems.filter((item) => item.label === "unclear").length,
    missing: activeItems.filter((item) => item.label === "missing").length
  };

  const texts = buildRequestTexts(text);
  const quotedItems = itemsWithMissing.filter((item) => item.quote !== null);
  const quotesFound = quotedItems.filter((item) => verifyItemQuoteInTexts(texts, item)).length;
  const notices = buildNotices(rulesCandidates, itemsWithMissing);

  return {
    ok: true,
    message: null,
    mode,
    originalText: text,
    texts,
    items: itemsWithMissing,
    questions,
    checks: {
      quotesFound,
      quotesTotal: quotedItems.length,
      downgraded,
      rejectedCandidates
    },
    counts,
    notices
  };
}

export interface SourceExtractionResult {
  mode: AnalysisMode;
  items: Item[];
  rulesExtracted: ExtractedCandidate[];
  downgraded: number;
  rejectedCandidates: number;
}

/**
 * Shared pure extraction pipeline used for request text, client replies, and follow-ups:
 * segment -> cues -> rules & optional AI candidate exact-match -> Check B meaning flags ->
 * 7 label rules -> post-merge quote check against THAT source text -> Guess-Risk evaluation.
 * AI never assigns labels or risk directly.
 */
export function extractItemsForSourceText(
  text: string,
  options: {
    textId?: TextId;
    origin?: Origin;
    candidates?: Candidate[];
  } = {}
): SourceExtractionResult {
  const textId = options.textId ?? "request";
  const origin = options.origin ?? "client_request";
  const candidates = options.candidates;
  const hasAi = candidates !== undefined;
  const sourceTexts: SourceTextEntry[] = [{ id: textId, label: textId, text }];

  const sentences = segmentText(text);
  const cues = detectCues(text, sentences);
  const rulesExtracted = extractAll(text, sentences, cues);
  const rulesQuoteChecked = runQuoteCheck(text, rulesExtracted);
  const rulesFlagged = applyMeaningFlags(
    text,
    sentences,
    cues,
    rulesQuoteChecked.candidates
  );
  const rulesItems = attachOriginAndTextId(labelCandidates(rulesFlagged), textId, origin);

  if (!hasAi) {
    let totalDowngraded = rulesQuoteChecked.downgraded;
    const verifiedRulesItems = rulesItems.map((item) => {
      if (item.quote === null || textId === "request") {
        return item;
      }
      if (!verifyItemQuoteInTexts(sourceTexts, item)) {
        totalDowngraded += 1;
        return {
          ...item,
          label: "unclear" as const,
          isExclusion: false,
          reason: "Quote check failed; downgraded to Unclear."
        };
      }
      return item;
    });

    return {
      mode: "rules_only",
      items: applyRiskRanking(verifiedRulesItems),
      rulesExtracted,
      downgraded: totalDowngraded,
      rejectedCandidates: 0
    };
  }

  // Locate each AI candidate quote by exact case-sensitive match in `text`.
  let rejectedCandidates = 0;
  const locatedCandidates: FlaggedCandidate[] = [];

  for (const candidate of candidates) {
    const span = locateExactCandidateSpan(text, candidate);
    if (span === null) {
      rejectedCandidates += 1;
      continue;
    }

    const aiNote =
      candidate.explanation.trim().length > 0 ? candidate.explanation.trim() : null;
    locatedCandidates.push({
      decision: candidate.decision,
      category: candidate.category || "feature",
      isExclusion: false,
      title: candidate.title.trim() || candidate.quote,
      quote: candidate.quote,
      spans: [span],
      reason: `Candidate quote located in original text: "${candidate.quote}".`,
      flags: [],
      followUp: null,
      source: "ai",
      aiNote
    });
  }

  const flaggedAiCandidates = evaluateAiCandidates(text, sentences, cues, locatedCandidates);
  const aiItems = attachOriginAndTextId(
    labelCandidates(flaggedAiCandidates).map((item) => ({
      ...item,
      source: "ai" as const
    })),
    textId,
    origin
  );

  const mergedItems: Item[] = rulesItems.map((item) => ({ ...item }));

  for (const aiItem of aiItems) {
    const matchingRulesItem = mergedItems.find(
      (r) =>
        r.source === "rules" &&
        r.decision === aiItem.decision &&
        spanListsOverlap(r.spans, aiItem.spans)
    );
    if (matchingRulesItem) {
      if (aiItem.aiNote && matchingRulesItem.aiNote === null) {
        matchingRulesItem.aiNote = aiItem.aiNote;
      }
      continue;
    }

    const duplicateAiItem = mergedItems.find(
      (m) =>
        m.source === "ai" &&
        m.decision === aiItem.decision &&
        spanListsOverlap(m.spans, aiItem.spans)
    );
    if (duplicateAiItem) {
      if (aiItem.aiNote && duplicateAiItem.aiNote === null) {
        duplicateAiItem.aiNote = aiItem.aiNote;
      }
      continue;
    }

    mergedItems.push(aiItem);
  }

  mergedItems.sort((a, b) => (a.spans[0]?.start ?? 0) - (b.spans[0]?.start ?? 0));
  const indexedMerged: Item[] = mergedItems.map((item, idx) => ({
    ...item,
    id: `I${idx + 1}`
  }));

  let totalDowngraded = rulesQuoteChecked.downgraded;
  const quoteVerifiedMerged = indexedMerged.map((item) => {
    if (item.quote === null) {
      return item;
    }
    if (!verifyItemQuoteInTexts(sourceTexts, item)) {
      totalDowngraded += 1;
      return {
        ...item,
        label: "unclear" as const,
        isExclusion: false,
        reason: "Quote check failed after merge; downgraded to Unclear."
      };
    }
    return item;
  });

  return {
    mode: "ai_assisted",
    items: applyRiskRanking(quoteVerifiedMerged),
    rulesExtracted,
    downgraded: totalDowngraded,
    rejectedCandidates
  };
}

/**
 * Pure, deterministic rules-only analysis pipeline (Section 9):
 * validate -> segment -> detect cues -> extract -> quote check ->
 * meaning flags -> label -> missing-decision pass -> risk -> questions -> counts & notices.
 */
export function analyse(text: string): AnalysisResult {
  const validation = validateInput(text);
  if (!validation.ok) {
    return buildValidationFailureResult(text, validation.message, "rules_only");
  }

  const extracted = extractItemsForSourceText(text, {
    textId: "request",
    origin: "client_request"
  });
  const items = applyRiskRanking(addMissingDecisions(extracted.items));

  return finalizeResult(
    text,
    "rules_only",
    items,
    extracted.rulesExtracted,
    extracted.downgraded,
    0
  );
}

// DECISION NEEDED: quote matching strictness for AI candidates.
// Default: exact, case-sensitive substring match with no whitespace normalisation.
function locateExactCandidateSpan(text: string, candidate: Candidate): Span | null {
  if (!candidate || typeof candidate.quote !== "string" || candidate.quote.trim().length === 0) {
    return null;
  }
  if (!VALID_DECISIONS.has(candidate.decision)) {
    return null;
  }

  const { quote, start, end } = candidate;
  if (
    start !== null &&
    end !== null &&
    Number.isInteger(start) &&
    Number.isInteger(end) &&
    start >= 0 &&
    end <= text.length &&
    start < end &&
    text.slice(start, end) === quote
  ) {
    return { start, end };
  }

  const foundIndex = text.indexOf(quote);
  if (foundIndex === -1) {
    return null;
  }

  return {
    start: foundIndex,
    end: foundIndex + quote.length
  };
}

/**
 * Pure, deterministic AI-assisted analysis pipeline (Modification Brief v3 Section 6).
 * Validates every AI candidate quote against `text`, runs Check B cues and the 7 label
 * rules in order, merges with rules-only extractors, verifies all quotes, and runs
 * the rules-only Missing-decision pass.
 */
export function analyseWithCandidates(text: string, candidates: Candidate[]): AnalysisResult {
  // 1. Validate the input text first.
  const validation = validateInput(text);
  if (!validation.ok) {
    return buildValidationFailureResult(text, validation.message, "ai_assisted");
  }

  // 2–7. Shared exact-quote candidate verification, Check B cues, 7 label rules, and merge.
  const extracted = extractItemsForSourceText(text, {
    textId: "request",
    origin: "client_request",
    candidates
  });

  // 8. Missing-decision pass and deterministic Guess-Risk evaluation.
  const finalItems = applyRiskRanking(addMissingDecisions(extracted.items));

  // 9. Questions, counts, and notices.
  return finalizeResult(
    text,
    "ai_assisted",
    finalItems,
    extracted.rulesExtracted,
    extracted.downgraded,
    extracted.rejectedCandidates
  );
}
