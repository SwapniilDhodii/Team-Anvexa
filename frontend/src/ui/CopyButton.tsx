import { useEffect, useRef, useState } from "react";

interface CopyButtonProps {
  text: string;
  label: string;
  buttonId?: string;
}

/**
 * Copies plain text using navigator.clipboard with an offscreen textarea fallback,
 * announcing status changes politely for screen readers.
 */
export function CopyButton({ text, label, buttonId }: CopyButtonProps) {
  const [statusMessage, setStatusMessage] = useState<string>("");
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  function announce(msg: string) {
    setStatusMessage(msg);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setStatusMessage("");
    }, 2500);
  }

  async function handleCopy() {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        announce("Copied");
        return;
      } catch {
        // Fall through to legacy selection copy fallback below.
      }
    }

    try {
      const helper = document.createElement("textarea");
      helper.value = text;
      helper.setAttribute("readonly", "");
      helper.style.position = "fixed";
      helper.style.left = "-9999px";
      document.body.appendChild(helper);
      helper.select();
      const copied = document.execCommand("copy");
      document.body.removeChild(helper);
      announce(copied ? "Copied" : "Select the text and copy it manually.");
    } catch {
      announce("Select the text and copy it manually.");
    }
  }

  return (
    <div className="copy-control">
      <button
        id={buttonId}
        type="button"
        className="btn btn-secondary"
        onClick={() => {
          void handleCopy();
        }}
      >
        <svg
          className="btn-icon"
          viewBox="0 0 24 24"
          width="16"
          height="16"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
        </svg>
        <span>{label}</span>
      </button>
      <span className="copy-status" role="status" aria-live="polite">
        {statusMessage}
      </span>
    </div>
  );
}
