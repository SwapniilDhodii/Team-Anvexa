import { CLIENT_EXTRACT_TIMEOUT_MS } from "../constants";
import type { Candidate } from "../engine/types";

export type ExtractErrorCode =
  | "CONFIG_MISSING"
  | "AI_TIMEOUT"
  | "RATE_LIMITED"
  | "AI_UNAVAILABLE"
  | "AI_BAD_RESPONSE"
  | "INVALID_INPUT"
  | "NETWORK_ERROR"
  | "CANCELLED";

export type ExtractClientResult =
  | {
      ok: true;
      candidates: Candidate[];
      droppedCount: number;
    }
  | {
      ok: false;
      code: ExtractErrorCode;
      message: string;
    };

export const FALLBACK_ERROR_MESSAGES: Record<
  Exclude<ExtractErrorCode, "CANCELLED" | "INVALID_INPUT">,
  string
> = {
  CONFIG_MISSING:
    "AI analysis is not set up on this server. Showing rules-only analysis.",
  AI_TIMEOUT: "The AI took too long. Showing rules-only analysis.",
  RATE_LIMITED: "Too many requests right now. Showing rules-only analysis.",
  AI_UNAVAILABLE:
    "The AI service could not return a usable result. Showing rules-only analysis.",
  AI_BAD_RESPONSE:
    "The AI service could not return a usable result. Showing rules-only analysis.",
  NETWORK_ERROR: "Could not reach the analysis server. Showing rules-only analysis."
};

export const DEFAULT_CLIENT_TIMEOUT_MS = CLIENT_EXTRACT_TIMEOUT_MS;

export function mapBackendErrorToResult(
  code: string | undefined,
  httpStatus: number
): ExtractClientResult {
  if (code === "CONFIG_MISSING" || httpStatus === 503) {
    return {
      ok: false,
      code: "CONFIG_MISSING",
      message: FALLBACK_ERROR_MESSAGES.CONFIG_MISSING
    };
  }
  if (code === "AI_TIMEOUT" || httpStatus === 504) {
    return {
      ok: false,
      code: "AI_TIMEOUT",
      message: FALLBACK_ERROR_MESSAGES.AI_TIMEOUT
    };
  }
  if (code === "RATE_LIMITED" || httpStatus === 429) {
    return {
      ok: false,
      code: "RATE_LIMITED",
      message: FALLBACK_ERROR_MESSAGES.RATE_LIMITED
    };
  }
  if (code === "INVALID_INPUT" || httpStatus === 422) {
    return {
      ok: false,
      code: "INVALID_INPUT",
      message:
        "The request could not be accepted by the server. Showing rules-only analysis."
    };
  }
  return {
    ok: false,
    code: code === "AI_BAD_RESPONSE" ? "AI_BAD_RESPONSE" : "AI_UNAVAILABLE",
    message: FALLBACK_ERROR_MESSAGES.AI_UNAVAILABLE
  };
}

interface ExtractOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  baseUrl?: string;
}

/**
 * Sends pasted client text solely to our FastAPI backend (`POST {VITE_API_BASE_URL}/api/extract`).
 * Never logs the user text and enforces an AbortController timeout slightly above the backend timeout.
 */
export async function extractCandidatesFromBackend(
  text: string,
  options: ExtractOptions = {}
): Promise<ExtractClientResult> {
  const configuredBase = (
    options.baseUrl ??
    import.meta.env.VITE_API_BASE_URL ??
    ""
  )
    .trim()
    .replace(/\/+$/, "");
  const endpoint = `${configuredBase}/api/extract`;
  const timeoutMs = options.timeoutMs ?? DEFAULT_CLIENT_TIMEOUT_MS;

  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => {
    controller.abort();
  };

  if (options.signal) {
    if (options.signal.aborted) {
      return { ok: false, code: "CANCELLED", message: "Analysis cancelled." };
    }
    options.signal.addEventListener("abort", onExternalAbort, { once: true });
  }

  const timerId = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ text }),
      signal: controller.signal
    });

    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      return {
        ok: false,
        code: "AI_BAD_RESPONSE",
        message: FALLBACK_ERROR_MESSAGES.AI_BAD_RESPONSE
      };
    }

    if (!response.ok) {
      const errObj =
        typeof body === "object" &&
        body !== null &&
        "error" in body &&
        typeof (body as { error?: unknown }).error === "object"
          ? (body as { error?: { code?: string } }).error
          : undefined;
      return mapBackendErrorToResult(errObj?.code, response.status);
    }

    if (
      typeof body !== "object" ||
      body === null ||
      !Array.isArray((body as { candidates?: unknown }).candidates)
    ) {
      return {
        ok: false,
        code: "AI_BAD_RESPONSE",
        message: FALLBACK_ERROR_MESSAGES.AI_BAD_RESPONSE
      };
    }

    const parsed = body as { candidates: Candidate[]; dropped_count?: unknown };
    const droppedCount =
      typeof parsed.dropped_count === "number" && parsed.dropped_count >= 0
        ? parsed.dropped_count
        : 0;

    return {
      ok: true,
      candidates: parsed.candidates,
      droppedCount
    };
  } catch (error) {
    if (options.signal?.aborted) {
      return { ok: false, code: "CANCELLED", message: "Analysis cancelled." };
    }
    if (
      timedOut ||
      (error instanceof DOMException && error.name === "AbortError")
    ) {
      return {
        ok: false,
        code: "AI_TIMEOUT",
        message: FALLBACK_ERROR_MESSAGES.AI_TIMEOUT
      };
    }
    return {
      ok: false,
      code: "NETWORK_ERROR",
      message: FALLBACK_ERROR_MESSAGES.NETWORK_ERROR
    };
  } finally {
    globalThis.clearTimeout(timerId);
    if (options.signal) {
      options.signal.removeEventListener("abort", onExternalAbort);
    }
  }
}
