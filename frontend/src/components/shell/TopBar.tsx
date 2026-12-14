import type { RefObject } from "react";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { StatusBadge } from "../ui/StatusBadge";

export type TopBarSaveStatus = "guest" | "idle" | "saving" | "saved" | "error";

interface TopBarProps {
  projectLabel: string;
  historyCount: number;
  drawerOpen: boolean;
  menuTriggerRef: RefObject<HTMLButtonElement>;
  onOpenDrawer: () => void;
  onUndoLastAccepted: () => void;
  onRequestClearSession: () => void;
  showProjectControls?: boolean;
  isSignedIn?: boolean;
  userName?: string | null;
  saveStatus?: TopBarSaveStatus;
  onRetrySave?: () => void;
  onOpenSignIn?: () => void;
  onOpenProfile?: () => void;
}

/**
 * Quiet top utility bar with responsive drawer trigger, concise project label,
 * honest session/save indicator, Undo, Clear session, and signed-in / Sign in actions.
 */
export function TopBar({
  projectLabel,
  historyCount,
  drawerOpen,
  menuTriggerRef,
  onOpenDrawer,
  onUndoLastAccepted,
  onRequestClearSession,
  showProjectControls = true,
  isSignedIn = false,
  userName = null,
  saveStatus = "guest",
  onRetrySave,
  onOpenSignIn,
  onOpenProfile
}: TopBarProps) {
  return (
    <header className="br-topbar">
      <div className="br-topbar-left">
        <Button
          ref={menuTriggerRef}
          variant="secondary"
          size="sm"
          icon="menu"
          className="br-mobile-menu-trigger"
          aria-expanded={drawerOpen}
          aria-controls="app-sidebar"
          onClick={onOpenDrawer}
        >
          Menu
        </Button>

        {showProjectControls && <span className="br-topbar-project">{projectLabel}</span>}

        {!isSignedIn ? (
          <span className="br-session-notice">
            <Icon name="info" size={14} />
            <span>Not saved. Refreshing clears this session.</span>
          </span>
        ) : saveStatus === "saving" ? (
          <StatusBadge tone="accent" icon="clock">
            Saving...
          </StatusBadge>
        ) : saveStatus === "saved" ? (
          <StatusBadge tone="confirmed" icon="check">
            Saved
          </StatusBadge>
        ) : saveStatus === "error" ? (
          <span className="br-save-error-inline">
            <StatusBadge tone="missing" icon="warning">
              Not saved
            </StatusBadge>
            {onRetrySave && (
              <button type="button" className="br-inline-link-btn" onClick={onRetrySave}>
                Retry
              </button>
            )}
          </span>
        ) : (
          <StatusBadge tone="neutral" icon="user">
            Signed in
          </StatusBadge>
        )}
      </div>

      <div className="br-topbar-actions">
        {showProjectControls && (
          <>
            <Button
              variant="secondary"
              size="sm"
              icon="undo"
              disabled={historyCount === 0}
              onClick={onUndoLastAccepted}
              title={historyCount === 0 ? "No accepted changes to undo" : undefined}
            >
              Undo{historyCount > 0 ? ` (${historyCount})` : ""}
            </Button>

            <Button variant="ghost" size="sm" icon="trash" onClick={onRequestClearSession}>
              Clear session
            </Button>
          </>
        )}

        {isSignedIn && onOpenProfile && (
          <Button variant="secondary" size="sm" icon="user" onClick={onOpenProfile}>
            {userName?.trim() || "Profile"}
          </Button>
        )}

        {!isSignedIn && onOpenSignIn && (
          <Button variant="secondary" size="sm" icon="logIn" onClick={onOpenSignIn}>
            Sign in
          </Button>
        )}
      </div>
    </header>
  );
}
