import type { SessionFileData } from "../engine/sessionFile";
import type { Proposal } from "../engine/types";

export interface AccountUser {
  id: string;
  name: string;
  email: string;
  created_at: string;
}

export interface ProjectSummary {
  id: string;
  name: string;
  client_name: string;
  input_source: string;
  confirmed_count: number;
  unclear_count: number;
  missing_count: number;
  created_at: string;
  updated_at: string;
}

export interface ProjectDetail extends ProjectSummary {
  original_text: string;
  snapshot: Partial<SessionFileData> & Record<string, unknown>;
}

export interface PersistedChatMessage {
  id: string;
  project_id: string;
  role: "user" | "assistant";
  text: string;
  proposals: Proposal[];
  seq: number;
  created_at: string;
}

export interface ProjectSavePayload {
  name: string;
  client_name: string;
  input_source: string;
  original_text: string;
  snapshot: Partial<SessionFileData> & Record<string, unknown>;
}

export type AccountErrorCode =
  | "INVALID_INPUT"
  | "AUTH_REQUIRED"
  | "AUTH_FAILED"
  | "EMAIL_EXISTS"
  | "CSRF_FAILED"
  | "RATE_LIMITED"
  | "PROJECT_NOT_FOUND"
  | "NETWORK_ERROR"
  | "SERVER_ERROR";

export type AccountApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: AccountErrorCode; message: string };

function getApiBase(): string {
  return (import.meta.env.VITE_API_BASE_URL ?? "").trim().replace(/\/+$/, "");
}

function mapErrorCode(rawCode: string | undefined, status: number): AccountErrorCode {
  if (status === 429 || rawCode === "RATE_LIMITED") {
    return "RATE_LIMITED";
  }
  if (status === 409 || rawCode === "EMAIL_EXISTS") {
    return "EMAIL_EXISTS";
  }
  if (status === 403 || rawCode === "CSRF_FAILED") {
    return "CSRF_FAILED";
  }
  if (status === 404 || rawCode === "PROJECT_NOT_FOUND") {
    return "PROJECT_NOT_FOUND";
  }
  if (status === 401) {
    return rawCode === "AUTH_FAILED" ? "AUTH_FAILED" : "AUTH_REQUIRED";
  }
  if (status === 422 || rawCode === "INVALID_INPUT") {
    return "INVALID_INPUT";
  }
  return "SERVER_ERROR";
}

function defaultErrorMessage(code: AccountErrorCode): string {
  switch (code) {
    case "AUTH_FAILED":
      return "Email or password is incorrect.";
    case "AUTH_REQUIRED":
      return "Sign in to view and save projects.";
    case "EMAIL_EXISTS":
      return "An account with this email already exists.";
    case "CSRF_FAILED":
      return "Security token mismatch. Refresh and try again.";
    case "RATE_LIMITED":
      return "Too many attempts. Please wait a minute before trying again.";
    case "PROJECT_NOT_FOUND":
      return "Project could not be found.";
    case "NETWORK_ERROR":
      return "Could not reach the server. Check your connection and try again.";
    case "INVALID_INPUT":
      return "Check your entered details and try again.";
    case "SERVER_ERROR":
      return "The server could not complete that request. Please retry.";
  }
}

async function requestJson<T>(
  path: string,
  options: {
    method?: "GET" | "POST" | "PUT" | "DELETE";
    csrfToken?: string | null;
    body?: unknown;
    baseUrl?: string;
  } = {}
): Promise<AccountApiResult<T>> {
  const base = (options.baseUrl ?? getApiBase()).trim().replace(/\/+$/, "");
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (options.csrfToken) {
    headers["X-CSRF-Token"] = options.csrfToken;
  }

  try {
    const response = await fetch(`${base}${path}`, {
      method: options.method ?? "GET",
      credentials: "include",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined
    });

    let parsed: unknown = null;
    try {
      parsed = await response.json();
    } catch {
      parsed = null;
    }

    if (!response.ok) {
      const errObj =
        typeof parsed === "object" &&
        parsed !== null &&
        "error" in parsed &&
        typeof (parsed as { error?: unknown }).error === "object"
          ? (parsed as { error?: { code?: string; message?: string } }).error
          : undefined;
      const code = mapErrorCode(errObj?.code, response.status);
      return {
        ok: false,
        code,
        message: errObj?.message || defaultErrorMessage(code)
      };
    }

    return { ok: true, data: parsed as T };
  } catch {
    return {
      ok: false,
      code: "NETWORK_ERROR",
      message: defaultErrorMessage("NETWORK_ERROR")
    };
  }
}

export function getCurrentAccount(baseUrl?: string) {
  return requestJson<{ user: AccountUser; csrf_token: string }>("/api/auth/me", {
    method: "GET",
    baseUrl
  });
}

export function registerAccount(
  payload: { name: string; email: string; password: string },
  baseUrl?: string
) {
  return requestJson<{ user: AccountUser; csrf_token: string }>("/api/auth/register", {
    method: "POST",
    body: payload,
    baseUrl
  });
}

export function loginAccount(
  payload: { email: string; password: string },
  baseUrl?: string
) {
  return requestJson<{ user: AccountUser; csrf_token: string }>("/api/auth/login", {
    method: "POST",
    body: payload,
    baseUrl
  });
}

export function logoutAccount(csrfToken: string, baseUrl?: string) {
  return requestJson<{ ok: boolean }>("/api/auth/logout", {
    method: "POST",
    csrfToken,
    baseUrl
  });
}

export function deleteAccount(
  csrfToken: string,
  confirmEmail: string,
  baseUrl?: string
) {
  return requestJson<{ deleted: boolean }>("/api/account", {
    method: "DELETE",
    csrfToken,
    body: { confirm_email: confirmEmail },
    baseUrl
  });
}

export function listProjects(
  params: { query?: string; sort?: "updated" | "created" | "name" } = {},
  baseUrl?: string
) {
  const qs = new URLSearchParams();
  if (params.query && params.query.trim()) {
    qs.set("q", params.query.trim());
  }
  if (params.sort) {
    qs.set("sort", params.sort);
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return requestJson<{ projects: ProjectSummary[] }>(`/api/projects${suffix}`, {
    method: "GET",
    baseUrl
  });
}

export function createProject(
  csrfToken: string,
  payload: ProjectSavePayload,
  baseUrl?: string
) {
  return requestJson<{ project: ProjectDetail }>("/api/projects", {
    method: "POST",
    csrfToken,
    body: payload,
    baseUrl
  });
}

export function getProject(projectId: string, baseUrl?: string) {
  return requestJson<{ project: ProjectDetail }>(`/api/projects/${encodeURIComponent(projectId)}`, {
    method: "GET",
    baseUrl
  });
}

export function updateProject(
  csrfToken: string,
  projectId: string,
  payload: ProjectSavePayload,
  baseUrl?: string
) {
  return requestJson<{ project: ProjectDetail }>(
    `/api/projects/${encodeURIComponent(projectId)}`,
    {
      method: "PUT",
      csrfToken,
      body: payload,
      baseUrl
    }
  );
}

export function deleteProject(csrfToken: string, projectId: string, baseUrl?: string) {
  return requestJson<{ deleted: boolean }>(
    `/api/projects/${encodeURIComponent(projectId)}`,
    {
      method: "DELETE",
      csrfToken,
      baseUrl
    }
  );
}

export function listProjectMessages(projectId: string, baseUrl?: string) {
  return requestJson<{ messages: PersistedChatMessage[] }>(
    `/api/projects/${encodeURIComponent(projectId)}/messages`,
    {
      method: "GET",
      baseUrl
    }
  );
}

export function createProjectMessage(
  csrfToken: string,
  projectId: string,
  payload: { role: "user" | "assistant"; text: string; proposals: Proposal[]; seq?: number },
  baseUrl?: string
) {
  return requestJson<{ message: PersistedChatMessage }>(
    `/api/projects/${encodeURIComponent(projectId)}/messages`,
    {
      method: "POST",
      csrfToken,
      body: payload,
      baseUrl
    }
  );
}
