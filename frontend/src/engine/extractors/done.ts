import { DONE_PHRASES } from "../../data/cueLists";
import { findPhraseMatches } from "../cues";
import type { Sentence } from "../segment";
import type { ExtractedCandidate } from "./index";

/**
 * Extracts explicit definition-of-done or acceptance statements (Section 9.4).
 */
export function extractDone(text: string, sentences: Sentence[]): ExtractedCandidate[] {
  const results: ExtractedCandidate[] = [];

  for (const sentence of sentences) {
    const hits = findPhraseMatches(sentence.text, DONE_PHRASES, sentence.start);
    if (hits.length === 0) {
      continue;
    }

    const first = hits[0];
    // Capture from the acceptance phrase to the end of the sentence when it states a condition.
    const trailing = text.slice(first.end, sentence.end).trim();
    const leading = text.slice(sentence.start, first.start).trim();
    if (trailing.length < 3 && leading.length < 3) {
      continue;
    }

    const spanStart = trailing.length >= 3 ? first.start : sentence.start;
    const spanEnd = sentence.end;
    const quote = text.slice(spanStart, spanEnd);

    results.push({
      decision: "DONE",
      category: "constraint",
      isExclusion: false,
      title: quote,
      quote,
      spans: [{ start: spanStart, end: spanEnd }],
      reason: `Explicit acceptance condition stated: "${quote}".`,
      flags: [],
      followUp: null
    });
  }

  return results;
}
