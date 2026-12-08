import {
  BUDGET_LOW_WORDS,
  CURRENCY_CODES,
  CURRENCY_PREFIX_SYMBOLS
} from "../../data/cueLists";
import { VAGUE_LEXICON } from "../../data/vagueLexicon";
import { escapeRegExp, findContainingClause, findPhraseMatches } from "../cues";
import type { Sentence } from "../segment";
import type { Flag } from "../types";
import type { ExtractedCandidate } from "./index";

const APPROXIMATOR_TERMS = VAGUE_LEXICON.filter((v) => v.category === "approximators").map(
  (v) => v.term
);

const SYMBOL_ALT = CURRENCY_PREFIX_SYMBOLS.map(escapeRegExp).join("");
const CODE_ALT = CURRENCY_CODES.map(escapeRegExp).join("|");

const PREFIX_CURRENCY_PATTERN = new RegExp(
  `(?:[${SYMBOL_ALT}]|\\b(?:${CODE_ALT}))\\s*\\d[\\d,]*(?:\\.\\d{1,2})?(?:\\s*[kK]\\b|\\s*(?:lakhs?|lakh|crores?|crore)\\b)?`,
  "gi"
);
const SUFFIX_CURRENCY_PATTERN = new RegExp(
  `\\b\\d[\\d,]*(?:\\.\\d{1,2})?(?:\\s*[kK]\\b|\\s*(?:lakhs?|lakh|crores?|crore)\\b)?\\s*(?:${CODE_ALT})(?![a-zA-Z0-9_])`,
  "gi"
);

function normalizeCurrency(raw: string): string {
  return raw.replace(/\s+/g, "").toLowerCase();
}

/**
 * Extracts explicit currency amounts and explicit low-budget phrases (Section 9.4).
 */
export function extractBudget(text: string, sentences: Sentence[]): ExtractedCandidate[] {
  const results: ExtractedCandidate[] = [];
  const claimedSpans: Array<{ start: number; end: number }> = [];

  const patterns = [PREFIX_CURRENCY_PATTERN, SUFFIX_CURRENCY_PATTERN];

  for (const pattern of patterns) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null = pattern.exec(text);
    while (match !== null) {
      const rawStart = match.index;
      const end = rawStart + match[0].length;
      const overlaps = claimedSpans.some((s) => rawStart < s.end && end > s.start);

      if (!overlaps) {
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
                note: "Approximate budget amount, not a fixed figure."
              });
            }
          }
        }

        const quote = text.slice(start, end);
        claimedSpans.push({ start, end });
        results.push({
          decision: "BUDGET",
          category: "budget",
          isExclusion: false,
          title: quote,
          quote,
          spans: [{ start, end }],
          reason:
            flags.length > 0
              ? `Approximate budget stated ("${quote}").`
              : `Explicit budget stated: "${quote}".`,
          flags,
          followUp: null,
          normalizedValue: normalizeCurrency(match[0])
        });
      }

      match = pattern.exec(text);
    }
  }

  // Catch multi-word vague budget phrasing such as "budget is low".
  const lowMatches = findPhraseMatches(text, BUDGET_LOW_WORDS, 0);
  for (const m of lowMatches) {
    const overlaps = claimedSpans.some((s) => m.start < s.end && m.end > s.start);
    if (overlaps) {
      continue;
    }
    claimedSpans.push({ start: m.start, end: m.end });
    results.push({
      decision: "BUDGET",
      category: "budget",
      isExclusion: false,
      title: m.text,
      quote: m.text,
      spans: [{ start: m.start, end: m.end }],
      reason: `Vague budget phrasing "${m.text}" without an exact currency figure.`,
      flags: [
        {
          type: "vague",
          text: m.text,
          start: m.start,
          end: m.end,
          note: "Vague budget wording: no currency amount given."
        }
      ],
      followUp: null
    });
  }

  return results;
}
