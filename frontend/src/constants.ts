// Shared application constants so limits and status messages live in one place.
// Keep this file free of React, UI, or network imports so src/engine stays pure.

export const MAX_INPUT_CHARS = 20000;
export const MIN_WORD_COUNT = 3;
export const CLIENT_EXTRACT_TIMEOUT_MS = 25000;

export const REQUEST_CHANGED_MESSAGE =
  "The request changed. Press Analyse to refresh the review.";
export const CANCELLED_MESSAGE = "Analysis cancelled.";
export const UNEXPECTED_ERROR_MESSAGE =
  "Something went wrong. Your text is still in the box.";
