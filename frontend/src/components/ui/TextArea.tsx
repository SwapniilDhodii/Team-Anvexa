import type { KeyboardEvent, ReactNode } from "react";
import { Field } from "./Field";

interface TextAreaProps {
  id?: string;
  label: string;
  value: string;
  maxChars?: number;
  rows?: number;
  placeholder?: string;
  hint?: string;
  error?: string | null;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  onChange: (nextValue: string) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  footer?: ReactNode;
}

/**
 * Multi-line textarea built on Field with a live character counter
 * that warns visually above limit without ever silently slicing user input.
 */
export function TextArea({
  id,
  label,
  value,
  maxChars,
  rows = 6,
  placeholder,
  hint,
  error = null,
  required = false,
  disabled = false,
  readOnly = false,
  onChange,
  onKeyDown,
  footer
}: TextAreaProps) {
  const overLimit = typeof maxChars === "number" && value.length > maxChars;

  const counter = (
    <span
      className={`br-field-counter ${overLimit ? "is-over-limit" : ""}`.trim()}
      aria-live="off"
    >
      {typeof maxChars === "number"
        ? `${value.length.toLocaleString()} / ${maxChars.toLocaleString()}`
        : `${value.length.toLocaleString()} characters`}
    </span>
  );

  return (
    <Field
      id={id}
      label={label}
      required={required}
      hint={hint}
      error={error}
    >
      {({ inputId, describedBy, invalid }) => (
        <>
          <textarea
            id={inputId}
            className={`br-textarea ${invalid || overLimit ? "is-invalid" : ""}`.trim()}
            rows={rows}
            value={value}
            placeholder={placeholder}
            required={required}
            disabled={disabled}
            readOnly={readOnly}
            aria-invalid={invalid || overLimit || undefined}
            aria-describedby={describedBy}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={onKeyDown}
          />
          <div className="br-textarea-footer">{counter}</div>
          {footer}
        </>
      )}
    </Field>
  );
}
