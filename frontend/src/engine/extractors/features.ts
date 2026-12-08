import { FEATURE_TERMS } from "../../data/featureTerms";
import { findPhraseMatches, type DetectedCues } from "../cues";
import type { ExtractedCandidate } from "./index";

/**
 * Extracts explicit features and feature exclusions from featureTerms.ts (Section 9.4).
 */
export function extractFeatures(
  text: string,
  cues: DetectedCues,
  claimedDeliverables: ExtractedCandidate[]
): ExtractedCandidate[] {
  const results: ExtractedCandidate[] = [];

  // 1. Add explicit feature exclusions first (e.g., "No login needed", "No blog").
  for (const ex of cues.exclusions) {
    if (ex.targetKind !== "feature") {
      continue;
    }
    results.push({
      decision: "FEATURES",
      category: "exclusion",
      isExclusion: true,
      title: `${ex.targetTitle}: not required`,
      quote: ex.quote,
      spans: [{ start: ex.start, end: ex.end }],
      reason: "Client explicitly stated this feature is not needed.",
      flags: [
        {
          type: "negation",
          text: ex.cueText,
          start: ex.cueStart,
          end: ex.cueEnd,
          note: "Explicit exclusion pattern directly governs this feature."
        }
      ],
      followUp: null,
      distinctKey: ex.targetKey
    });
  }

  // 2. Match positive feature aliases longest-first across the original text.
  const aliasToEntry = new Map<string, (typeof FEATURE_TERMS)[number]>();
  const allAliases: string[] = [];
  for (const entry of FEATURE_TERMS) {
    for (const alias of entry.aliases) {
      aliasToEntry.set(alias.toLowerCase(), entry);
      allAliases.push(alias);
    }
  }

  const matches = findPhraseMatches(text, allAliases, 0);

  for (const m of matches) {
    const entry = aliasToEntry.get(m.term.toLowerCase());
    if (!entry) {
      continue;
    }

    // Skip if already claimed by a standalone deliverable (e.g., standalone "blog").
    const overlapsDeliverable = claimedDeliverables.some((d) =>
      d.spans.some((s) => m.start < s.end && m.end > s.start)
    );
    if (overlapsDeliverable) {
      continue;
    }

    // Skip if already covered by an explicit exclusion.
    const overlapsExclusion = results.some((r) =>
      r.spans.some((s) => m.start < s.end && m.end > s.start)
    );
    if (overlapsExclusion) {
      continue;
    }

    results.push({
      decision: "FEATURES",
      category: "feature",
      isExclusion: false,
      title: entry.title,
      quote: m.text,
      spans: [{ start: m.start, end: m.end }],
      reason: `Explicit feature requested: "${m.text}".`,
      flags: [],
      followUp: entry.followUp,
      distinctKey: entry.key
    });
  }

  return results;
}
