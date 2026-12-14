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

function validateBoundedShortText(
  text: string,
  emptyMessage: string,
  tooLongMessage: string
): ValidationResult {
  if (text.trim().length === 0) {
    return { ok: false, message: emptyMessage };
  }

  if (text.length > MAX_INPUT_CHARS) {
    return { ok: false, message: tooLongMessage };
  }

  return { ok: true, message: null };
}

/**
 * Validates pasted client replies (Section 5B / 7).
 * Allows concise 1-2 word answers while enforcing non-empty text and the 20,000-char limit.
 */
export function validateReplyInput(text: string): ValidationResult {
  return validateBoundedShortText(
    text,
    VALIDATION_MESSAGES.replyEmpty,
    VALIDATION_MESSAGES.replyTooLong
  );
}

/**
 * Validates pasted follow-up messages for Change Check (Section 5C / 7).
 */
export function validateMessageInput(text: string): ValidationResult {
  return validateBoundedShortText(
    text,
    VALIDATION_MESSAGES.messageEmpty,
    VALIDATION_MESSAGES.messageTooLong
  );
}
