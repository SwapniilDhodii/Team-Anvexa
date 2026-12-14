import { useEffect, useRef, type KeyboardEvent } from "react";
import { StatusBadge } from "./StatusBadge";

export interface TabOption<T extends string = string> {
  id: T;
  label: string;
  count?: number;
}

interface TabsProps<T extends string = string> {
  options: TabOption<T>[];
  activeId: T;
  onChange: (nextId: T) => void;
  ariaLabel: string;
}

/**
 * Accessible tab strip with ARIA roles, keyboard ArrowLeft/ArrowRight/Home/End navigation,
 * horizontal overflow with mobile edge fade, and active-tab scroll-into-view.
 */
export function Tabs<T extends string = string>({
  options,
  activeId,
  onChange,
  ariaLabel
}: TabsProps<T>) {
  const scrollWrapRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  function revealTabHorizontally(tabEl: HTMLButtonElement | null) {
    const scroller = scrollWrapRef.current;
    if (!tabEl || !scroller) {
      return;
    }
    const left = tabEl.offsetLeft;
    const right = left + tabEl.offsetWidth;
    if (left < scroller.scrollLeft) {
      scroller.scrollLeft = Math.max(0, left - 8);
    } else if (right > scroller.scrollLeft + scroller.clientWidth) {
      scroller.scrollLeft = right - scroller.clientWidth + 8;
    }
  }

  useEffect(() => {
    const activeIndex = optionsRef.current.findIndex((opt) => opt.id === activeId);
    if (activeIndex < 0) {
      return;
    }
    revealTabHorizontally(tabRefs.current[activeIndex] ?? null);
  }, [activeId]);

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) {
    if (options.length === 0) {
      return;
    }

    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % options.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + options.length) % options.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = options.length - 1;
    }

    if (nextIndex === null) {
      return;
    }

    event.preventDefault();
    const target = options[nextIndex];
    if (!target) {
      return;
    }
    onChange(target.id);
    const targetEl = tabRefs.current[nextIndex];
    if (targetEl) {
      targetEl.focus();
      revealTabHorizontally(targetEl);
    }
  }

  return (
    <div className="br-tabs-outer">
      <div
        ref={scrollWrapRef}
        className="br-tabs-scroll"
        role="tablist"
        aria-label={ariaLabel}
      >
        {options.map((tab, index) => {
          const isActive = tab.id === activeId;
          return (
            <button
              key={tab.id}
              id={`tab-${tab.id}`}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={`panel-${tab.id}`}
              tabIndex={isActive ? 0 : -1}
              className={`br-tab-btn ${isActive ? "is-active" : ""}`.trim()}
              onClick={() => onChange(tab.id)}
              onKeyDown={(e) => handleKeyDown(e, index)}
            >
              <span>{tab.label}</span>
              {typeof tab.count === "number" && (
                <StatusBadge tone={isActive ? "accent" : "neutral"}>{tab.count}</StatusBadge>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
