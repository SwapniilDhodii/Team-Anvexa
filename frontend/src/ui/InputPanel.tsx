import { MAX_INPUT_CHARS } from "../constants";

interface InputPanelProps {
  value: string;
  isLoading: boolean;
  canRetryAi: boolean;
  statusMessage: string | null;
  statusKind: "error" | "info" | null;
  compact?: boolean;
  onChange: (nextValue: string) => void;
  onAnalyse: () => void;
  onCancel: () => void;
  onRetryAi: () => void;
  onLoadExample: () => void;
  onClear: () => void;
}

const MAX_DISPLAY_LIMIT = MAX_INPUT_CHARS.toLocaleString();

export function InputPanel({
  value,
  isLoading,
  canRetryAi,
  statusMessage,
  statusKind,
  compact = false,
  onChange,
  onAnalyse,
  onCancel,
  onRetryAi,
  onLoadExample,
  onClear
}: InputPanelProps) {
  const overLimit = value.length > MAX_INPUT_CHARS;

  return (
    <section
      className={`card input-panel ${compact ? "is-compact" : ""}`}
      aria-labelledby="input-heading"
    >
      <div className="panel-header-row">
        <div>
          <label id="input-heading" htmlFor="client-request-textarea" className="panel-title">
            {compact ? "Client request" : "Paste a client request to build a checked brief"}
          </label>
          {!compact && (
            <p className="helper-note helper-note-tight">
              Highlights confirmed scope, flags vague wording, and drafts deliverables and client questions.
            </p>
          )}
        </div>
        <span
          className={`char-counter ${overLimit ? "is-over-limit" : ""}`}
          aria-live="off"
        >
          {value.length.toLocaleString()} / {MAX_DISPLAY_LIMIT}
        </span>
      </div>

      <textarea
        id="client-request-textarea"
        className={`request-textarea ${compact ? "is-compact" : ""}`}
        rows={compact ? 2 : 7}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Paste one client message or email here (for example: Build a modern website quickly...)"
      />

      <div className="composer-footer">
        <div className="button-row">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={isLoading}
            onClick={onLoadExample}
          >
            Try the example
          </button>

          <button type="button" className="btn btn-ghost" onClick={onClear}>
            Clear
          </button>

          {isLoading && (
            <button type="button" className="btn btn-secondary" onClick={onCancel}>
              Cancel
            </button>
          )}

          <button
            type="button"
            className="btn btn-primary"
            disabled={isLoading}
            onClick={onAnalyse}
          >
            {isLoading && (
              <svg
                className="btn-icon spin-icon"
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                aria-hidden="true"
              >
                <path d="M21 12a9 9 0 1 1-6.219-8.56" />
              </svg>
            )}
            <span>{isLoading ? "Analysing..." : "Analyse"}</span>
          </button>
        </div>
      </div>

      <div
        role="status"
        aria-live="polite"
        className={
          isLoading
            ? "status-banner is-info"
            : statusMessage
              ? `status-banner ${statusKind === "error" ? "is-error" : "is-info"}`
              : "status-banner is-empty"
        }
      >
        {(isLoading || statusMessage) && (
          <div className="status-banner-content">
            <span>{isLoading ? "Analysing..." : statusMessage}</span>
            {!isLoading && canRetryAi && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onRetryAi}
              >
                Retry AI analysis
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
