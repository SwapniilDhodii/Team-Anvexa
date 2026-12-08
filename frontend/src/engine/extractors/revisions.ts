import { NUMBER_WORDS, REVISION_NOUNS } from "../../data/cueLists";
import { VAGUE_LEXICON } from "../../data/vagueLexicon";
import { escapeRegExp, findContainingClause, findPhraseMatches } from "../cues";
import type { Sentence } from "../segment";
import type { Flag } from "../types";
import type { ExtractedCandidate } from "./index";

const APPROXIMATOR_TERMS = VAGUE_LEXICON.filter((v) => v.category === "approximators").map(
  (v) => v.term
);

const NUMBER_WORD_ALT = Object.keys(NUMBER_WORDS).join("|");
const REV_NOUN_ALT = REVISION_NOUNS.map(escapeRegExp).join("|");
const REVISION_COUNT_PATTERN = new RegExp(
  `\\b(\\d{1,2}|${NUMBER_WORD_ALT})\\s+(${REV_NOUN_ALT})\\b`,
  "gi"
);
const NO_REVISION_PATTERN = new RegExp(`\\b(no|without|zero)\\s+(${REV_NOUN_ALT})\\b`, "gi");

function parseRevisionCount(token: string): number | null {
  const lower = token.toLowerCase();
  if (/^\d+$/.test(lower)) {
    return Number.parseInt(lower, 10);
  }
  return NUMBER_WORDS[lower] ?? null;
}

/**
 * Extracts explicit revision counts or explicit "no revisions" exclusions (Section 9.4).
 */
export function extractRevisions(text: string, sentences: Sentence[]): ExtractedCandidate[] {
  const results: ExtractedCandidate[] = [];

  NO_REVISION_PATTERN.lastIndex = 0;
  let noMatch: RegExpExecArray | null = NO_REVISION_PATTERN.exec(text);
  while (noMatch !== null) {
    const start = noMatch.index;
    const end = start + noMatch[0].length;
    results.push({
      decision: "REVISIONS",
      category: "exclusion",
      isExclusion: true,
      title: "Revisions: not included",
      quote: noMatch[0],
      spans: [{ start, end }],
      reason: `Client stated no revisions included ("${noMatch[0]}").`,
      flags: [
        {
          type: "negation",
          text: noMatch[1],
          start,
          end: start + noMatch[1].length,
          note: "Explicit exclusion stated by client."
        }
      ],
      followUp: null,
      normalizedValue: "0"
    });
    noMatch = NO_REVISION_PATTERN.exec(text);
  }

  REVISION_COUNT_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null = REVISION_COUNT_PATTERN.exec(text);
  while (match !== null) {
    const rawStart = match.index;
    const end = rawStart + match[0].length;
    const count = parseRevisionCount(match[1]);

    if (count !== null && count >= 0) {
      const clause = findContainingClause(sentences, { start: rawStart, end });
      const flags: Flag[] = [];
      let start = rawStart;

      if (clause) {
        const prefix = text.slice(clause.start, rawStart);
        const approxHits = findPhraseMatches(prefix, APPROXIMATOR_TERMS, clause.start);
        if (approxHits.length > 0) {
          const last = approxHits[approxHits.length - 1];
          if (/^\s*$/.test(text.slice(last.end, rawStart))) {
            start = last.start;
            flags.push({
              type: "approximate",
              text: last.text,
              start: last.start,
              end: last.end,
              note: "Approximate revision count, not a fixed limit."
            });
          }
        }
      }

      const quote = text.slice(start, end);
      results.push({
        decision: "REVISIONS",
        category: "constraint",
        isExclusion: false,
        title: `${count} ${count === 1 ? "revision" : "revisions"}`,
        quote,
        spans: [{ start, end }],
        reason:
          flags.length > 0
            ? `Approximate revision count stated ("${quote}").`
            : `Explicit revision limit stated: "${quote}".`,
        flags,
        followUp: null,
        normalizedValue: String(count)
      });
    }

    match = REVISION_COUNT_PATTERN.exec(text);
  }

  return results;
}
