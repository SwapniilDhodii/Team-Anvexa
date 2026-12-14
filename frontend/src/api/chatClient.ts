import { CLIENT_EXTRACT_TIMEOUT_MS } from "../constants";
import type { ChatMessage, Item, Proposal } from "../engine/types";
import type { ExtractErrorCode } from "./extractClient";

export const MAX_CHAT_MESSAGE_LENGTH = 2000;
export const MAX_CHAT_HISTORY_TURNS = 20;
export const MAX_CHAT_FINDINGS = 60;

export const CHAT_AI_UNAVAILABLE_MESSAGE =
  "The AI service could not return a usable result.";

export const CHAT_NEEDS_AI_MESSAGE =
  "The conversation needs the AI service. The rest of the app still works.";

export type ChatValidationResult =
  | { ok: true }
  | { ok: false; message: string };

export function validateChatMessage(raw: string): ChatValidationResult {
  if (!raw || raw.trim().length === 0) {
    return { ok: false, message: "Message is empty." };
  }
  if (raw.length > MAX_CHAT_MESSAGE_LENGTH) {
    return {
      ok: false,
      message: "Message is too long (limit 2,000 characters)."
    };
  }
  return { ok: true };
}

export interface ChatRequestOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  baseUrl?: string;
  originalText: string;
  items: Item[];
  history: ChatMessage[];
  message: string;
  includeBrief: boolean;
  briefText?: string;
}

export type ChatClientResult =
  | {
      ok: true;
      reply: string;
      proposals: Proposal[];
      droppedProposals: number;
    }
  | {
      ok: false;
      code: ExtractErrorCode;
      message: string;
    };

function mapChatError(code: string | undefined, httpStatus: number): ChatClientResult {
  if (code === "INVALID_INPUT" || httpStatus === 422) {
    return {
      ok: false,
      code: "INVALID_INPUT",
      message: "The message or context was rejected by the server."
    };
  }
  if (code === "RATE_LIMITED" || httpStatus === 429) {
    return {
      ok: false,
      code: "RATE_LIMITED",
      message: CHAT_AI_UNAVAILABLE_MESSAGE
    };
  }
  if (code === "AI_TIMEOUT" || httpStatus === 504) {
    return {
      ok: false,
      code: "AI_TIMEOUT",
      message: CHAT_AI_UNAVAILABLE_MESSAGE
    };
  }
  if (code === "CONFIG_MISSING" || httpStatus === 503) {
    return {
      ok: false,
      code: "CONFIG_MISSING",
      message: CHAT_AI_UNAVAILABLE_MESSAGE
    };
  }
  return {
    ok: false,
    code: code === "AI_BAD_RESPONSE" ? "AI_BAD_RESPONSE" : "AI_UNAVAILABLE",
    message: CHAT_AI_UNAVAILABLE_MESSAGE
  };
}

/**
 * Stateless chat client sending request, findings summary, optional brief,
 * and up to the latest 20 history turns solely to our FastAPI `POST /api/chat`.
 */
export async function sendChatMessageToBackend(
  options: ChatRequestOptions
): Promise<ChatClientResult> {
  const validation = validateChatMessage(options.message);
  if (!validation.ok) {
    return { ok: false, code: "INVALID_INPUT", message: validation.message };
  }

  const configuredBase = (
    options.baseUrl ??
    import.meta.env.VITE_API_BASE_URL ??
    ""
  )
    .trim()
    .replace(/\/+$/, "");
  const endpoint = `${configuredBase}/api/chat`;
  const timeoutMs = options.timeoutMs ?? CLIENT_EXTRACT_TIMEOUT_MS;

  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => {
    controller.abort();
  };

  if (options.signal) {
    if (options.signal.aborted) {
      return { ok: false, code: "CANCELLED", message: "Generation stopped." };
    }
    options.signal.addEventListener("abort", onExternalAbort, { once: true });
  }

  const timerId = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const boundedFindings = options.items
    .filter((item) => !item.dismissed && item.origin !== "ai_suggestion")
    .slice(0, MAX_CHAT_FINDINGS)
    .map((item) => ({
      id: item.id,
      decision: item.decision,
      label: item.label,
      title: item.title.slice(0, 200),
      quote: item.quote !== null ? item.quote.slice(0, 500) : null,
      reason: item.reason.slice(0, 400)
    }));

  const boundedHistory = options.history
    .slice(-MAX_CHAT_HISTORY_TURNS)
    .map((turn) => ({
      role: turn.role,
      text: turn.text.slice(0, MAX_CHAT_MESSAGE_LENGTH)
    }));

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        original_text: options.originalText,
        findings: boundedFindings,
        history: boundedHistory,
        message: options.message,
        include_brief: options.includeBrief,
        ...(options.includeBrief && options.briefText
          ? { brief_text: options.briefText }
          : {})
      }),
      signal: controller.signal
    });

    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      return {
        ok: false,
        code: "AI_BAD_RESPONSE",
        message: CHAT_AI_UNAVAILABLE_MESSAGE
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
      return mapChatError(errObj?.code, response.status);
    }

    if (
      typeof body !== "object" ||
      body === null ||
      typeof (body as { reply?: unknown }).reply !== "string" ||
      !Array.isArray((body as { proposals?: unknown }).proposals)
    ) {
      return {
        ok: false,
        code: "AI_BAD_RESPONSE",
        message: CHAT_AI_UNAVAILABLE_MESSAGE
      };
    }

    const parsed = body as {
      reply: string;
      proposals: Array<{
        id: string;
        kind: Proposal["kind"];
        decision: Proposal["decision"];
        content: string;
        reason: string;
        relatedItemId: string | null;
        quote: string | null;
      }>;
      dropped_proposals?: unknown;
    };

    const normalizedProposals: Proposal[] = parsed.proposals.map((p) => ({
      id: p.id,
      kind: p.kind,
      decision: p.decision ?? null,
      content: p.content,
      reason: p.reason,
      relatedItemId: p.relatedItemId ?? null,
      quote: p.quote ?? null,
      status: "pending"
    }));

    return {
      ok: true,
      reply: parsed.reply,
      proposals: normalizedProposals,
      droppedProposals:
        typeof parsed.dropped_proposals === "number" && parsed.dropped_proposals >= 0
          ? parsed.dropped_proposals
          : 0
    };
  } catch (error) {
    if (options.signal?.aborted) {
      return { ok: false, code: "CANCELLED", message: "Generation stopped." };
    }
    if (
      timedOut ||
      (error instanceof DOMException && error.name === "AbortError")
    ) {
      return {
        ok: false,
        code: "AI_TIMEOUT",
        message: CHAT_AI_UNAVAILABLE_MESSAGE
      };
    }
    return {
      ok: false,
      code: "NETWORK_ERROR",
      message: CHAT_AI_UNAVAILABLE_MESSAGE
    };
  } finally {
    globalThis.clearTimeout(timerId);
    if (options.signal) {
      options.signal.removeEventListener("abort", onExternalAbort);
    }
  }
}
