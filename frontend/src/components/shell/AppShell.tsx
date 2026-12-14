import { useCallback, useRef, useState, type ReactNode } from "react";
import { Button } from "../ui/Button";
import { ErrorBoundary } from "../ui/ErrorBoundary";
import { LiveRegion } from "../ui/LiveRegion";
import { StatusBadge } from "../ui/StatusBadge";
import { Tabs, type TabOption } from "../ui/Tabs";
import { Sidebar, type SidebarFooterLink, type SidebarNavGroup } from "./Sidebar";
import { TopBar, type TopBarSaveStatus } from "./TopBar";

export interface StepNavTarget {
  label: string;
  onNavigate: () => void;
}

interface AppShellProps {
  projectLabel: string;
  screenLabel: string;
  screenSubtitle?: string;
  sidebarGroups: SidebarNavGroup[];
  sidebarFooterLinks?: SidebarFooterLink[];
  activeSidebarId: string;
  onSelectSidebar: (id: string) => void;
  onBrandClick?: () => void;
  showProjectControls?: boolean;
  projectTabs?: TabOption[];
  activeTabId?: string;
  onSelectTab?: (id: string) => void;
  historyCount: number;
  onUndoLastAccepted: () => void;
  onRequestClearSession: () => void;
  onBackToStart: () => void;
  liveAnnouncement: string;
  modeText?: string | null;
  isAiMode?: boolean;
  isSignedIn?: boolean;
  userName?: string | null;
  saveStatus?: TopBarSaveStatus;
  onRetrySave?: () => void;
  onOpenSignIn?: () => void;
  onOpenProfile?: () => void;
  headerBack?: StepNavTarget | null;
  headerActions?: ReactNode;
  backStep?: StepNavTarget | null;
  nextStep?: StepNavTarget | null;
  boundaryResetKey?: string;
  children: ReactNode;
}

/**
 * Shared application shell with skip link, deep navy sidebar / responsive drawer,
 * persistent session / save indicator, clean sub-tabs, header back navigation,
 * ErrorBoundary around each screen, and Back / Next linear step footer.
 */
export function AppShell({
  projectLabel,
  screenLabel,
  screenSubtitle,
  sidebarGroups,
  sidebarFooterLinks = [],
  activeSidebarId,
  onSelectSidebar,
  onBrandClick,
  showProjectControls = true,
  projectTabs = [],
  activeTabId = "",
  onSelectTab,
  historyCount,
  onUndoLastAccepted,
  onRequestClearSession,
  onBackToStart,
  liveAnnouncement,
  modeText = null,
  isAiMode = false,
  isSignedIn = false,
  userName = null,
  saveStatus = "guest",
  onRetrySave,
  onOpenSignIn,
  onOpenProfile,
  headerBack = null,
  headerActions,
  backStep = null,
  nextStep = null,
  boundaryResetKey,
  children
}: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);

  const handleCloseDrawer = useCallback(() => {
    setDrawerOpen(false);
  }, []);

  const handleRestoreMenuFocus = useCallback(() => {
    menuTriggerRef.current?.focus();
  }, []);

  return (
    <div className="br-shell">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>

      <Sidebar
        groups={sidebarGroups}
        footerLinks={sidebarFooterLinks}
        activeId={activeSidebarId}
        drawerOpen={drawerOpen}
        onSelect={onSelectSidebar}
        onBrandClick={onBrandClick}
        onCloseDrawer={handleCloseDrawer}
        onRestoreMenuFocus={handleRestoreMenuFocus}
      />

      <div className="br-shell-body">
        <TopBar
          projectLabel={projectLabel}
          historyCount={historyCount}
          drawerOpen={drawerOpen}
          menuTriggerRef={menuTriggerRef}
          onOpenDrawer={() => setDrawerOpen(true)}
          onUndoLastAccepted={onUndoLastAccepted}
          onRequestClearSession={onRequestClearSession}
          showProjectControls={showProjectControls}
          isSignedIn={isSignedIn}
          userName={userName}
          saveStatus={saveStatus}
          onRetrySave={onRetrySave}
          onOpenSignIn={onOpenSignIn}
          onOpenProfile={onOpenProfile}
        />

        {projectTabs.length > 0 && onSelectTab && (
          <div className="br-tabbar-wrap">
            <div className="br-tabbar-card">
              <Tabs
                options={projectTabs}
                activeId={activeTabId}
                onChange={onSelectTab}
                ariaLabel="Project steps"
              />
            </div>
          </div>
        )}

        <main id="main-content" className="br-main" tabIndex={-1}>
          <LiveRegion message={liveAnnouncement} />

          <div className="br-screen-header">
            <div className="br-screen-title-row">
              {headerBack && (
                <Button variant="ghost" size="sm" icon="arrowLeft" onClick={headerBack.onNavigate}>
                  {headerBack.label}
                </Button>
              )}
              <div>
                <h1 className="br-screen-title">{screenLabel}</h1>
                {screenSubtitle && <p className="br-screen-subtitle">{screenSubtitle}</p>}
              </div>
            </div>
            {(modeText || headerActions) && (
              <div className="br-topbar-actions">
                {modeText && (
                  <StatusBadge
                    tone={isAiMode ? "accent" : "neutral"}
                    icon={isAiMode ? "shield" : "fileText"}
                  >
                    {modeText}
                  </StatusBadge>
                )}
                {headerActions}
              </div>
            )}
          </div>

          <div className="br-screen-body">
            <ErrorBoundary
              screenLabel={screenLabel}
              onBackToStart={onBackToStart}
              resetKey={boundaryResetKey}
            >
              {children}
            </ErrorBoundary>
          </div>

          {(backStep || nextStep) && (
            <nav className="br-flow-footer" aria-label="Screen progression">
              {backStep ? (
                <Button variant="secondary" icon="arrowLeft" onClick={backStep.onNavigate}>
                  Back: {backStep.label}
                </Button>
              ) : (
                <span className="br-flow-footer-spacer" aria-hidden="true" />
              )}

              {nextStep && (
                <Button variant="primary" onClick={nextStep.onNavigate}>
                  Next: {nextStep.label}
                </Button>
              )}
            </nav>
          )}
        </main>
      </div>
    </div>
  );
}
