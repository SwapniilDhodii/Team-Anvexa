import { Field } from "./Field";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface SelectProps {
  id?: string;
  label: string;
  value: string;
  options: readonly SelectOption[];
  placeholderOption?: string;
  hint?: string;
  error?: string | null;
  required?: boolean;
  disabled?: boolean;
  onChange: (nextValue: string) => void;
}

/**
 * Accessible native `<select>` input wrapped in Field for predictable label, hint, and error linkage.
 */
export function Select({
  id,
  label,
  value,
  options,
  placeholderOption,
  hint,
  error = null,
  required = false,
  disabled = false,
  onChange
}: SelectProps) {
  return (
    <Field id={id} label={label} required={required} hint={hint} error={error}>
      {({ inputId, describedBy, invalid }) => (
        <select
          id={inputId}
          className={`br-select ${invalid ? "is-invalid" : ""}`.trim()}
          value={value}
          required={required}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          onChange={(event) => onChange(event.target.value)}
        >
          {placeholderOption !== undefined && <option value="">{placeholderOption}</option>}
          {options.map((opt) => (
            <option key={opt.value} value={opt.value} disabled={opt.disabled}>
              {opt.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}
