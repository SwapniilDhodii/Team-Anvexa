import type { DetectedCues } from "../cues";
import type { Sentence } from "../segment";
import type { DecisionId, Flag, Span } from "../types";
import { extractBudget } from "./budget";
import { extractContent } from "./content";
import { extractDates } from "./dates";
import { extractDeliverables } from "./deliverable";
import { extractDone } from "./done";
import { extractFeatures } from "./features";
import { extractPages } from "./pages";
import { extractRevisions } from "./revisions";
import { extractStyle } from "./style";

export interface ExtractedCandidate {
  decision: DecisionId;
  category: string;
  isExclusion: boolean;
  title: string;
  quote: string;
  spans: Span[];
  reason: string;
  flags: Flag[];
  followUp: string | null;
  normalizedValue?: string;
  websiteSupported?: boolean;
  distinctKey?: string;
}

/**
 * Runs all nine decision extractors on the validated, segmented request (Section 9.4).
 */
export function extractAll(
  text: string,
  sentences: Sentence[],
  cues: DetectedCues
): ExtractedCandidate[] {
  const deliverables = extractDeliverables(text, sentences, cues);
  const features = extractFeatures(text, cues, deliverables);

  const featureSpans = features.flatMap((f) => f.spans);
  const pages = extractPages(text, sentences, featureSpans);
  const dates = extractDates(text, sentences);
  const budget = extractBudget(text, sentences);
  const content = extractContent(text, sentences);
  const style = extractStyle(text);
  const revisions = extractRevisions(text, sentences);
  const done = extractDone(text, sentences);

  return [
    ...deliverables,
    ...features,
    ...pages,
    ...dates,
    ...budget,
    ...content,
    ...style,
    ...revisions,
    ...done
  ];
}
