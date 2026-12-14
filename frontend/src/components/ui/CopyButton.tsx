import { useEffect, useRef, useState } from "react";
import { Button } from "./Button";

interface CopyButtonProps {
  text: string;
  label: string;
  buttonId?: string;
  onCopyFeedback?: (copied: boolean, label: string) => void;
}

/**
 * Copies plain text using `navigator.clipboard` in a secure context, falling back
 * to a hidden `<textarea>` selection copy and telling the user to press Ctrl/Cmd+C if blocked.
 */
export function CopyButton({ text, label, buttonId, onCopyFeedback }: CopyButtonProps) {
  const [statusMessage, setStatusMessage] = useState<string>("");
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null && typeof window !== "undefined") {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  function announce(msg: string) {
    setStatusMessage(msg);
    if (typeof window === "undefined") {
      return;
    }
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setStatusMessage("");
    }, 2500);
  }

  async function handleCopy() {
    if (
      typeof window !== "undefined" &&
      window.isSecureContext &&
      typeof navigator !== "undefined" &&
      navigator.clipboard?.writeText
    ) {
      try {
        await navigator.clipboard.writeText(text);
        announce("Copied");
        onCopyFeedback?.(true, label);
        return;
      } catch {
        // Fall through to hidden textarea selection fallback below.
      }
    }

    if (typeof document === "undefined") {
      announce("Press Ctrl/Cmd+C to copy manually.");
      onCopyFeedback?.(false, label);
      return;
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
      if (copied) {
        announce("Copied");
      } else {
        announce("Press Ctrl/Cmd+C to copy manually.");
      }
      onCopyFeedback?.(copied, label);
    } catch {
      announce("Press Ctrl/Cmd+C to copy manually.");
      onCopyFeedback?.(false, label);
    }
  }

  return (
    <div className="copy-control">
      <Button
        id={buttonId}
        variant="secondary"
        size="sm"
        icon="copy"
        onClick={() => {
          void handleCopy();
        }}
      >
        {label}
      </Button>
      <span className="copy-status" role="status" aria-live="polite">
        {statusMessage}
      </span>
    </div>
  );
}
