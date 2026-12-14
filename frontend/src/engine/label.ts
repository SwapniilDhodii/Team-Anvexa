import type { FlaggedCandidate } from "./meaningFlags";
import type { Item, Label } from "./types";

/**
 * Applies labelling rules in exact Section 9.7 order (first match wins):
 * 1. Quote check failed -> Unclear
 * 2. Conditional, contrast, pronoun, or contradiction flag -> Unclear
 * 3. Negation matching an exclusion pattern -> Confirmed (isExclusion = true)
 * 4. Negation without an exclusion pattern -> Unclear
 * 5. Vague, approximate, relative_date, or ambiguous_date flag -> Unclear
 * 6. Otherwise explicit -> Confirmed
 * 7. Any doubt -> Unclear
 */
export function labelCandidate(candidate: FlaggedCandidate): {
  label: Label;
  isExclusion: boolean;
  reason: string;
} {
  const { flags } = candidate;

  // Rule 1: Quote check failed -> Unclear
  if (candidate.quoteCheckFailed) {
    return {
      label: "unclear",
      isExclusion: false,
      reason: candidate.reason || "Quote could not be verified in the original text."
    };
  }

  // Rule 2: conditional, contrast, pronoun, or contradiction flag -> Unclear
  const blockingFlag = flags.find(
    (f) =>
      f.type === "conditional" ||
      f.type === "contrast" ||
      f.type === "pronoun" ||
      f.type === "contradiction"
  );
  if (blockingFlag) {
    return {
      label: "unclear",
      isExclusion: false,
      reason: blockingFlag.note
    };
  }

  // Rule 3: negation matching an exclusion pattern -> Confirmed, isExclusion = true
  const hasNegation = flags.some((f) => f.type === "negation");
  if (hasNegation && candidate.isExclusion) {
    return {
      label: "confirmed",
      isExclusion: true,
      reason: candidate.reason || "Explicit exclusion stated in the client request."
    };
  }

  // Rule 4: negation without an exclusion pattern -> Unclear
  if (hasNegation && !candidate.isExclusion) {
    return {
      label: "unclear",
      isExclusion: false,
      reason: "Negation found without a clear exclusion pattern."
    };
  }

  // Rule 5: vague, approximate, relative_date, or ambiguous_date flag -> Unclear
  const uncertaintyFlag = flags.find(
    (f) =>
      f.type === "vague" ||
      f.type === "approximate" ||
      f.type === "relative_date" ||
      f.type === "ambiguous_date"
  );
  if (uncertaintyFlag) {
    return {
      label: "unclear",
      isExclusion: false,
      reason: uncertaintyFlag.note
    };
  }

  // Rule 6: otherwise explicit (valid non-empty quote and span) -> Confirmed
  if (candidate.quote !== null && candidate.quote.length > 0 && candidate.spans.length > 0) {
    return {
      label: "confirmed",
      isExclusion: candidate.isExclusion,
      reason: candidate.reason
    };
  }

  // Rule 7: any doubt -> Unclear
  return {
    label: "unclear",
    isExclusion: false,
    reason: candidate.reason || "Unclear wording: needs confirmation with the client."
  };
}

/**
 * Labels all candidates and assigns deterministic IDs ("I1", "I2", ...).
 */
export function labelCandidates(candidates: FlaggedCandidate[]): Item[] {
  return candidates.map((candidate, index) => {
    const decision = labelCandidate(candidate);
    return {
      id: `I${index + 1}`,
      decision: candidate.decision,
      category: candidate.category,
      label: decision.label,
      isExclusion: decision.isExclusion,
      title: candidate.title,
      quote: candidate.quote,
      spans: candidate.spans,
      reason: decision.reason,
      flags: candidate.flags,
      followUp: candidate.followUp,
      origin: "client_request",
      source: candidate.source ?? "rules",
      aiNote: candidate.aiNote ?? null,
      note: "",
      dismissed: false,
      risk: null
    };
  });
}
