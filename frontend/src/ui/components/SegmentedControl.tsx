import { useRef, type KeyboardEvent } from "react";

export interface SegmentedOption<T extends string = string> {
  id: T;
  label: string;
}

interface SegmentedControlProps<T extends string = string> {
  options: SegmentedOption<T>[];
  activeId: T;
  onChange: (nextId: T) => void;
  ariaLabel: string;
}

export function SegmentedControl<T extends string = string>({
  options,
  activeId,
  onChange,
  ariaLabel
}: SegmentedControlProps<T>) {
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (options.length === 0) {
      return;
    }
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (index + 1) % options.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (index - 1 + options.length) % options.length;
    }
    if (nextIndex === null) {
      return;
    }
    event.preventDefault();
    const nextOption = options[nextIndex];
    onChange(nextOption.id);
    buttonRefs.current[nextIndex]?.focus();
  }

  return (
    <div className="br-segmented" role="group" aria-label={ariaLabel}>
      {options.map((option, index) => {
        const active = option.id === activeId;
        return (
          <button
            key={option.id}
            ref={(el) => {
              buttonRefs.current[index] = el;
            }}
            type="button"
            className="br-segmented-btn"
            aria-pressed={active}
            onClick={() => onChange(option.id)}
            onKeyDown={(e) => handleKeyDown(e, index)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
