import { DELIVERABLE_NOUNS } from "../../data/deliverableNouns";
import { findContainingClause, findPhraseMatches, type DetectedCues } from "../cues";
import type { Sentence } from "../segment";
import type { ExtractedCandidate } from "./index";

const STANDALONE_BLOG_BUILD_PREFIX =
  /\b(?:build|create|make|develop|design|launch|start)\s+(?:a|an|my|our|new)?\s*$/i;

/**
 * Extracts explicit project deliverables from deliverableNouns.ts (Section 9.4).
 * "blog" is treated as a deliverable only when it appears as a standalone build request
 * with no primary website deliverable present.
 */
export function extractDeliverables(
  text: string,
  sentences: Sentence[],
  cues: DetectedCues
): ExtractedCandidate[] {
  const results: ExtractedCandidate[] = [];
  const allTerms = DELIVERABLE_NOUNS.map((d) => d.term);
  const matches = findPhraseMatches(text, allTerms, 0);

  const hasPrimaryDeliverable = matches.some((m) => {
    const entry = DELIVERABLE_NOUNS.find((d) => d.term.toLowerCase() === m.term.toLowerCase());
    if (!entry || entry.standaloneOnly) {
      return false;
    }
    const isExcluded = cues.exclusions.some(
      (ex) => ex.targetKind === "deliverable" && m.start >= ex.targetStart && m.end <= ex.targetEnd
    );
    return !isExcluded;
  });

  // First add explicit deliverable exclusions (e.g., "no mobile app needed").
  for (const ex of cues.exclusions) {
    if (ex.targetKind !== "deliverable") {
      continue;
    }
    results.push({
      decision: "DELIVERABLE",
      category: "exclusion",
      isExclusion: true,
      title: `${ex.targetTitle}: not required`,
      quote: ex.quote,
      spans: [{ start: ex.start, end: ex.end }],
      reason: "Client explicitly excluded this deliverable.",
      flags: [
        {
          type: "negation",
          text: ex.cueText,
          start: ex.cueStart,
          end: ex.cueEnd,
          note: "Explicit exclusion stated by client."
        }
      ],
      followUp: null,
      websiteSupported: true,
      distinctKey: ex.targetKey
    });
  }

  for (const m of matches) {
    const entry = DELIVERABLE_NOUNS.find((d) => d.term.toLowerCase() === m.term.toLowerCase());
    if (!entry) {
      continue;
    }

    const overlapsExclusion = results.some(
      (r) => r.spans.some((s) => m.start < s.end && m.end > s.start)
    );
    if (overlapsExclusion) {
      continue;
    }

    if (entry.standaloneOnly) {
      if (hasPrimaryDeliverable) {
        continue;
      }
      const clause = findContainingClause(sentences, { start: m.start, end: m.end });
      const clausePrefix = clause ? text.slice(clause.start, m.start) : text.slice(0, m.start);
      const hasConditionalInClause = clause
        ? cues.conditionals.some((c) => c.start >= clause.start && c.end <= clause.end)
        : false;
      if (!STANDALONE_BLOG_BUILD_PREFIX.test(clausePrefix) || hasConditionalInClause) {
        continue;
      }
    }

    const reason = entry.websiteSupported
      ? `Explicit deliverable stated: "${m.text}".`
      : `Non-website deliverable "${m.text}" found; only website projects are fully supported.`;

    results.push({
      decision: "DELIVERABLE",
      category: "deliverable",
      isExclusion: false,
      title: entry.title,
      quote: m.text,
      spans: [{ start: m.start, end: m.end }],
      reason,
      flags: [],
      followUp: entry.websiteSupported
        ? null
        : "Confirm whether this is part of the website scope or a separate project.",
      websiteSupported: entry.websiteSupported,
      distinctKey: entry.title.toLowerCase()
    });
  }

  return results;
}
