import type { ExtractedCandidate } from "./extractors/index";

export interface QuoteCheckCandidate extends ExtractedCandidate {
  quoteCheckFailed?: boolean;
}

export interface QuoteCheckSummary {
  candidates: QuoteCheckCandidate[];
  quotesFound: number;
  quotesTotal: number;
  downgraded: number;
}

function isValidSpan(text: string, start: number, end: number): boolean {
  return (
    Number.isInteger(start) &&
    Number.isInteger(end) &&
    start >= 0 &&
    end <= text.length &&
    start < end
  );
}

/**
 * Verifies every extracted candidate quote against `originalText` using exact
 * character offsets (Section 9.5). Mismatches downgrade to Unclear (or drop when
 * no usable span exists) and increment `downgraded`.
 */
export function runQuoteCheck(
  originalText: string,
  candidates: ExtractedCandidate[]
): QuoteCheckSummary {
  const verified: QuoteCheckCandidate[] = [];
  let quotesFound = 0;
  let quotesTotal = 0;
  let downgraded = 0;

  for (const candidate of candidates) {
    if (candidate.quote === null) {
      verified.push({ ...candidate });
      continue;
    }

    quotesTotal += 1;
    const primarySpan = candidate.spans[0];

    if (
      primarySpan !== undefined &&
      isValidSpan(originalText, primarySpan.start, primarySpan.end)
    ) {
      const actualSlice = originalText.slice(primarySpan.start, primarySpan.end);
      if (actualSlice === candidate.quote) {
        quotesFound += 1;
        verified.push({ ...candidate });
        continue;
      }

      // Usable span exists, but quote text did not match the slice: fix quote and downgrade.
      downgraded += 1;
      verified.push({
        ...candidate,
        quote: actualSlice,
        quoteCheckFailed: true,
        reason: `Quote check mismatch (expected "${candidate.quote}", found "${actualSlice}"); downgraded to Unclear.`
      });
      continue;
    }

    // No usable span at all: drop the unverified candidate and record the downgrade.
    downgraded += 1;
  }

  return {
    candidates: verified,
    quotesFound,
    quotesTotal,
    downgraded
  };
}
