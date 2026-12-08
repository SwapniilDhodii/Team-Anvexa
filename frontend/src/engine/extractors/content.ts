import {
  CONTENT_ACTORS_CLIENT,
  CONTENT_ACTORS_DEVELOPER,
  CONTENT_ASSET_NOUNS,
  CONTENT_SUPPLY_VERBS
} from "../../data/cueLists";
import { escapeRegExp } from "../cues";
import type { Sentence } from "../segment";
import type { ExtractedCandidate } from "./index";

const CLIENT_ACTORS_ALT = CONTENT_ACTORS_CLIENT.map(escapeRegExp).join("|");
const DEV_ACTORS_ALT = CONTENT_ACTORS_DEVELOPER.map(escapeRegExp).join("|");
const VERBS_ALT = CONTENT_SUPPLY_VERBS.map(escapeRegExp).join("|");
const ASSETS_ALT = CONTENT_ASSET_NOUNS.map(escapeRegExp).join("|");

const CLIENT_CONTENT_PATTERN = new RegExp(
  `\\b(?:${CLIENT_ACTORS_ALT})\\s+(?:already\\s+|also\\s+)?(?:${VERBS_ALT})\\b[^.!?;\\n]{0,45}?\\b(?:${ASSETS_ALT})(?:\\s+(?:and|&|,)\\s+(?:the\\s+)?(?:${ASSETS_ALT}))*\\b`,
  "gi"
);

const DEV_CONTENT_PATTERN = new RegExp(
  `\\b(?:${DEV_ACTORS_ALT})\\s+(?:need\\s+to\\s+|also\\s+)?(?:${VERBS_ALT})?\\s*[^.!?;\\n]{0,45}?\\b(?:${ASSETS_ALT})(?:\\s+(?:and|&|,)\\s+(?:the\\s+)?(?:${ASSETS_ALT}))*\\b`,
  "gi"
);

const SUPPLIED_BY_CLIENT_PATTERN = new RegExp(
  `\\b(?:${ASSETS_ALT})(?:\\s+(?:and|&|,)\\s+(?:${ASSETS_ALT}))*\\s+(?:will\\s+be\\s+)?(?:provided|supplied|sent)\\s+by\\s+(?:us|me|client|the\\s+client)\\b`,
  "gi"
);

/**
 * Extracts explicit statements of who supplies website text, images, or logo (Section 9.4).
 */
export function extractContent(_text: string, sentences: Sentence[]): ExtractedCandidate[] {
  const results: ExtractedCandidate[] = [];
  const claimed: Array<{ start: number; end: number }> = [];

  for (const sentence of sentences) {
    CLIENT_CONTENT_PATTERN.lastIndex = 0;
    let clientMatch: RegExpExecArray | null = CLIENT_CONTENT_PATTERN.exec(sentence.text);
    while (clientMatch !== null) {
      const start = sentence.start + clientMatch.index;
      const end = start + clientMatch[0].length;
      if (!claimed.some((c) => start < c.end && end > c.start)) {
        claimed.push({ start, end });
        results.push({
          decision: "CONTENT",
          category: "responsibility",
          isExclusion: false,
          title: "Client supplies content",
          quote: clientMatch[0],
          spans: [{ start, end }],
          reason: `Client stated responsibility for content: "${clientMatch[0]}".`,
          flags: [],
          followUp: null,
          normalizedValue: "client"
        });
      }
      clientMatch = CLIENT_CONTENT_PATTERN.exec(sentence.text);
    }

    SUPPLIED_BY_CLIENT_PATTERN.lastIndex = 0;
    let passiveMatch: RegExpExecArray | null = SUPPLIED_BY_CLIENT_PATTERN.exec(sentence.text);
    while (passiveMatch !== null) {
      const start = sentence.start + passiveMatch.index;
      const end = start + passiveMatch[0].length;
      if (!claimed.some((c) => start < c.end && end > c.start)) {
        claimed.push({ start, end });
        results.push({
          decision: "CONTENT",
          category: "responsibility",
          isExclusion: false,
          title: "Client supplies content",
          quote: passiveMatch[0],
          spans: [{ start, end }],
          reason: `Client stated responsibility for content: "${passiveMatch[0]}".`,
          flags: [],
          followUp: null,
          normalizedValue: "client"
        });
      }
      passiveMatch = SUPPLIED_BY_CLIENT_PATTERN.exec(sentence.text);
    }

    DEV_CONTENT_PATTERN.lastIndex = 0;
    let devMatch: RegExpExecArray | null = DEV_CONTENT_PATTERN.exec(sentence.text);
    while (devMatch !== null) {
      const start = sentence.start + devMatch.index;
      const end = start + devMatch[0].length;
      if (!claimed.some((c) => start < c.end && end > c.start)) {
        claimed.push({ start, end });
        results.push({
          decision: "CONTENT",
          category: "responsibility",
          isExclusion: false,
          title: "Developer supplies content",
          quote: devMatch[0],
          spans: [{ start, end }],
          reason: `Developer assigned responsibility for content: "${devMatch[0]}".`,
          flags: [],
          followUp: null,
          normalizedValue: "developer"
        });
      }
      devMatch = DEV_CONTENT_PATTERN.exec(sentence.text);
    }
  }

  return results;
}
