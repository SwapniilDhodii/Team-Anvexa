import type { ReactNode } from "react";
import { Button } from "./Button";
import { Icon, type IconName } from "./Icon";

export type NoticeTone = "info" | "warn" | "error" | "success";

interface NoticeProps {
  tone?: NoticeTone;
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  action?: ReactNode;
}

const TONE_ICONS: Record<NoticeTone, IconName> = {
  info: "info",
  warn: "warning",
  error: "error",
  success: "check"
};

/**
 * Feedback banner supporting info, warning, error, and success states with optional Retry trigger.
 */
export function Notice({
  tone = "info",
  title,
  message,
  onRetry,
  retryLabel = "Retry",
  action
}: NoticeProps) {
  const toneClass = tone === "info" ? "" : `br-notice-${tone}`;

  return (
    <div
      className={`br-notice ${toneClass}`.trim()}
      role={tone === "error" ? "alert" : "status"}
    >
      <div className="br-notice-content">
        <Icon name={TONE_ICONS[tone]} size={18} />
        <div>
          {title && <p className="br-notice-title">{title}</p>}
          <p className="br-notice-msg">{message}</p>
        </div>
      </div>

      {(action || onRetry) && (
        <div className="br-topbar-actions">
          {onRetry && (
            <Button variant="secondary" size="sm" onClick={onRetry}>
              {retryLabel}
            </Button>
          )}
          {action}
        </div>
      )}
    </div>
  );
}
