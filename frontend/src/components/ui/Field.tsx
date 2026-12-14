import { useId, type ReactNode } from "react";

export interface FieldRenderContext {
  inputId: string;
  describedBy: string | undefined;
  invalid: boolean;
}

interface FieldProps {
  id?: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string | null;
  counter?: ReactNode;
  children: ReactNode | ((context: FieldRenderContext) => ReactNode);
}

/**
 * Accessible form field wrapper linking label, hint, optional live counter, and alert error
 * via deterministic `htmlFor` and `aria-describedby` relationships.
 */
export function Field({
  id,
  label,
  required = false,
  hint,
  error = null,
  counter,
  children
}: FieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const invalid = Boolean(error);

  const describedByParts: string[] = [];
  if (hint) {
    describedByParts.push(hintId);
  }
  if (error) {
    describedByParts.push(errorId);
  }
  const describedBy = describedByParts.length > 0 ? describedByParts.join(" ") : undefined;

  return (
    <div className="br-field">
      <div className="br-field-head">
        <label htmlFor={inputId} className="br-field-label">
          <span>{label}</span>
          {required && (
            <span className="br-field-required" aria-hidden="true">
              *
            </span>
          )}
        </label>
        {counter}
      </div>

      {hint && (
        <p id={hintId} className="br-field-hint">
          {hint}
        </p>
      )}

      {typeof children === "function"
        ? children({ inputId, describedBy, invalid })
        : children}

      {error && (
        <p id={errorId} className="br-field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
