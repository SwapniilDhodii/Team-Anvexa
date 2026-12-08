import { MAX_INPUT_CHARS, MIN_WORD_COUNT } from "../constants";
import { VALIDATION_MESSAGES } from "../data/cueLists";

export interface ValidationResult {
  ok: boolean;
  message: string | null;
}

// Matches tokens containing at least one letter or digit in any script.
const WORD_CHAR_PATTERN = /[\p{L}\p{N}]/u;

/**
 * Validates the pasted client request before analysis (Section 9.1).
 * Never trims, slices, or alters the user's input text.
 */
export function validateInput(text: string): ValidationResult {
  if (text.trim().length === 0) {
    return { ok: false, message: VALIDATION_MESSAGES.empty };
  }

  // Check max length before word counting so huge single-token inputs report tooLong.
  if (text.length > MAX_INPUT_CHARS) {
    return { ok: false, message: VALIDATION_MESSAGES.tooLong };
  }

  const tokens = text.trim().split(/\s+/);
  let wordCount = 0;
  for (const token of tokens) {
    if (WORD_CHAR_PATTERN.test(token)) {
      wordCount += 1;
      if (wordCount >= MIN_WORD_COUNT) {
        return { ok: true, message: null };
      }
    }
  }

  return { ok: false, message: VALIDATION_MESSAGES.tooShort };
}
