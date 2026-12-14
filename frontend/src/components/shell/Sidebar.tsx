import { useEffect, useRef, type KeyboardEvent } from "react";
import { Icon, type IconName } from "../ui/Icon";
import { IconButton } from "../ui/IconButton";

export interface SidebarNavItem {
  id: string;
  label: string;
  icon: IconName;
  count?: number;
}

export interface SidebarNavGroup {
  id: string;
  label: string;
  items: SidebarNavItem[];
}

export interface SidebarFooterLink {
  id: string;
  label: string;
}

interface SidebarProps {
  groups: SidebarNavGroup[];
  activeId: string;
  drawerOpen: boolean;
  onSelect: (id: string) => void;
  onCloseDrawer: () => void;
  onRestoreMenuFocus: () => void;
  onBrandClick?: () => void;
  footerLinks?: SidebarFooterLink[];
}

const DRAWER_FOCUSABLES =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Deep-navy left sidebar (`232px` on `>=1024px`) collapsing into an accessible
 * keyboard-trapped navigation drawer below `1024px`.
 */
export function Sidebar({
  groups,
  activeId,
  drawerOpen,
  onSelect,
  onCloseDrawer,
  onRestoreMenuFocus,
  onBrandClick,
  footerLinks = []
}: SidebarProps) {
  const drawerRef = useRef<HTMLElement | null>(null);
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const flatItems = groups.flatMap((g) => g.items);

  useEffect(() => {
    if (!drawerOpen || typeof window === "undefined") {
      return;
    }

    closeButtonRef.current?.focus();

    function handleWindowKey(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseDrawer();
        onRestoreMenuFocus();
        return;
      }

      if (event.key === "Tab" && drawerRef.current) {
        const focusables = Array.from(
          drawerRef.current.querySelectorAll<HTMLElement>(DRAWER_FOCUSABLES)
        );
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (!first || !last) {
          event.preventDefault();
          return;
        }
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    window.addEventListener("keydown", handleWindowKey);
    return () => {
      window.removeEventListener("keydown", handleWindowKey);
    };
  }, [drawerOpen, onCloseDrawer, onRestoreMenuFocus]);

  function handleNavKeyDown(event: KeyboardEvent<HTMLButtonElement>, flatIndex: number) {
    if (flatItems.length === 0) {
      return;
    }

    let nextIndex: number | null = null;
    if (event.key === "ArrowDown") {
      nextIndex = (flatIndex + 1) % flatItems.length;
    } else if (event.key === "ArrowUp") {
      nextIndex = (flatIndex - 1 + flatItems.length) % flatItems.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = flatItems.length - 1;
    }

    if (nextIndex === null) {
      return;
    }

    event.preventDefault();
    buttonRefs.current[nextIndex]?.focus();
  }

  let runningIndex = 0;

  return (
    <>
      <div
        className={`br-sidebar-drawer-backdrop ${drawerOpen ? "is-open" : ""}`.trim()}
        aria-hidden="true"
        onClick={() => {
          onCloseDrawer();
          onRestoreMenuFocus();
        }}
      />

      <aside
        id="app-sidebar"
        ref={drawerRef}
        className={`br-sidebar ${drawerOpen ? "is-drawer-open" : ""}`.trim()}
        aria-label="Primary navigation"
      >
        <div>
          <div className="br-sidebar-head">
            {onBrandClick ? (
              <button
                type="button"
                className="br-brand br-brand-btn"
                onClick={() => {
                  onBrandClick();
                  if (drawerOpen) {
                    onCloseDrawer();
                  }
                }}
              >
                <svg viewBox="0 0 28 28" width="26" height="26" fill="none" aria-hidden="true">
                  <rect x="1" y="1" width="26" height="26" rx="6" fill="var(--accent)" />
                  <path
                    d="M8 8h8l3 3v9a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"
                    fill="var(--surface)"
                  />
                  <path
                    d="m10 15.2 2 1.9 4-3.8"
                    stroke="var(--accent)"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span className="br-brand-text">BriefReady</span>
              </button>
            ) : (
              <div className="br-brand">
                <svg viewBox="0 0 28 28" width="26" height="26" fill="none" aria-hidden="true">
                  <rect x="1" y="1" width="26" height="26" rx="6" fill="var(--accent)" />
                  <path
                    d="M8 8h8l3 3v9a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"
                    fill="var(--surface)"
                  />
                  <path
                    d="m10 15.2 2 1.9 4-3.8"
                    stroke="var(--accent)"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span className="br-brand-text">BriefReady</span>
              </div>
            )}

            <IconButton
              icon="close"
              ariaLabel="Close navigation menu"
              className="br-sidebar-close-btn"
              onClick={() => {
                onCloseDrawer();
                onRestoreMenuFocus();
              }}
            />
          </div>

          <nav className="br-sidebar-nav" aria-label="Workspace sections">
            {groups.map((group) => (
              <div key={group.id} className="br-nav-group">
                <span className="br-nav-group-label">{group.label}</span>
                <ul className="br-nav-list">
                  {group.items.map((item) => {
                    const currentFlatIndex = runningIndex;
                    runningIndex += 1;
                    const isActive = item.id === activeId;

                    return (
                      <li key={item.id}>
                        <button
                          ref={(el) => {
                            buttonRefs.current[currentFlatIndex] = el;
                          }}
                          type="button"
                          className={`br-nav-item-btn ${isActive ? "is-active" : ""}`.trim()}
                          aria-current={isActive ? "page" : undefined}
                          onClick={() => {
                            onSelect(item.id);
                            if (drawerOpen) {
                              onCloseDrawer();
                            }
                          }}
                          onKeyDown={(e) => handleNavKeyDown(e, currentFlatIndex)}
                        >
                          <span className="br-nav-item-main">
                            <Icon name={item.icon} size={17} />
                            <span className="br-nav-item-label">{item.label}</span>
                          </span>
                          {typeof item.count === "number" && (
                            <span className="br-nav-count">{item.count}</span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="br-sidebar-footer">
          {footerLinks.length > 0 && (
            <nav className="br-sidebar-footer-links" aria-label="Reference links">
              {footerLinks.map((link) => {
                const isActive = link.id === activeId;
                return (
                  <button
                    key={link.id}
                    type="button"
                    className={`br-sidebar-footer-btn ${isActive ? "is-active" : ""}`.trim()}
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => {
                      onSelect(link.id);
                      if (drawerOpen) {
                        onCloseDrawer();
                      }
                    }}
                  >
                    {link.label}
                  </button>
                );
              })}
            </nav>
          )}
          <p className="br-sidebar-footer-note">
            Quote-verified briefs. Working draft, not a contract.
          </p>
        </div>
      </aside>
    </>
  );
}
