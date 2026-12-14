'use client';

import { createContext, useActionState, useContext, type ReactNode } from 'react';
import type { FormState } from '@/lib/schemas';
import { fieldClass, Field } from './ui';

type Action = (state: FormState, formData: FormData) => Promise<FormState>;

const ErrorsContext = createContext<Record<string, string>>({});
// What the person typed last time, when the server refused the form (React resets forms after
// an action, so without this a refused form would come back empty).
const ValuesContext = createContext<Record<string, string> | null>(null);

function useTyped(name: string, fallback: string | number | null | undefined): string {
  const typed = useContext(ValuesContext);
  if (typed) return typed[name] ?? '';
  return fallback === null || fallback === undefined ? '' : String(fallback);
}

/** A form whose server action can return field errors; on success the action redirects. */
export function ActionForm({
  action,
  children,
  className,
}: {
  action: Action;
  children: ReactNode;
  className?: string;
}) {
  const [state, act, pending] = useActionState(action, null);
  return (
    <form action={act} noValidate>
      {state?.error && (
        <p
          role="alert"
          className="mb-4 rounded-tile bg-iron-soft px-3 py-2 text-sm whitespace-pre-line text-iron"
        >
          {state.error}
        </p>
      )}
      <ErrorsContext.Provider value={state?.fieldErrors ?? {}}>
        <ValuesContext.Provider value={state?.values ?? null}>
          {/* A new key after each refusal re-applies the typed values as defaults. */}
          <fieldset
            key={JSON.stringify(state?.values ?? null)}
            disabled={pending}
            className={className ?? 'space-y-4'}
          >
            {children}
          </fieldset>
        </ValuesContext.Provider>
      </ErrorsContext.Provider>
    </form>
  );
}

type InputProps = {
  name: string;
  label: string;
  defaultValue?: string | number | null;
  type?: string;
  required?: boolean;
  hint?: string;
  autoComplete?: string;
  inputMode?: 'numeric' | 'decimal' | 'email' | 'tel' | 'url' | 'text';
  rows?: number;
};

export function TextInput({
  name,
  label,
  defaultValue,
  type = 'text',
  required,
  hint,
  autoComplete,
  inputMode,
}: InputProps) {
  const error = useContext(ErrorsContext)[name];
  const value = useTyped(name, defaultValue);
  return (
    <Field
      name={name}
      label={required ? label : `${label} (optional)`}
      error={error}
      {...(hint ? { hint } : {})}
    >
      <input
        id={name}
        name={name}
        type={type}
        defaultValue={value}
        required={required}
        autoComplete={autoComplete ?? 'off'}
        inputMode={inputMode}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${name}-error` : undefined}
        className={fieldClass}
      />
    </Field>
  );
}

export function TextArea({ name, label, defaultValue, required, hint, rows = 4 }: InputProps) {
  const error = useContext(ErrorsContext)[name];
  const value = useTyped(name, defaultValue);
  return (
    <Field
      name={name}
      label={required ? label : `${label} (optional)`}
      error={error}
      {...(hint ? { hint } : {})}
    >
      <textarea
        id={name}
        name={name}
        rows={rows}
        defaultValue={value}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${name}-error` : undefined}
        className={fieldClass}
      />
    </Field>
  );
}

export function Select({
  name,
  label,
  options,
  defaultValue,
  required,
  blank,
}: {
  name: string;
  label: string;
  options: { value: string; label: string }[];
  defaultValue?: string | null;
  required?: boolean;
  blank?: string;
}) {
  const error = useContext(ErrorsContext)[name];
  const value = useTyped(name, defaultValue);
  return (
    <Field name={name} label={required || !blank ? label : `${label} (optional)`} error={error}>
      <select
        id={name}
        name={name}
        defaultValue={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${name}-error` : undefined}
        className={fieldClass}
      >
        {blank !== undefined && <option value="">{blank}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function Checkbox({
  name,
  label,
  defaultChecked,
  hint,
}: {
  name: string;
  label: string;
  defaultChecked?: boolean;
  hint?: string;
}) {
  const typed = useContext(ValuesContext);
  const checked = typed ? typed[name] === 'on' : (defaultChecked ?? false);
  return (
    <div className="flex items-start gap-3">
      <input
        id={name}
        name={name}
        type="checkbox"
        defaultChecked={checked}
        className="mt-1 size-5 accent-network"
      />
      <div>
        <label htmlFor={name} className="text-sm font-medium">
          {label}
        </label>
        {hint && <p className="text-xs text-muted">{hint}</p>}
      </div>
    </div>
  );
}

export function SubmitButton({ children }: { children: ReactNode }) {
  return (
    <button
      type="submit"
      className="inline-flex min-h-11 items-center justify-center rounded-full bg-network px-5 py-2 font-semibold text-on-accent hover:bg-network-bright disabled:opacity-60"
    >
      {children}
    </button>
  );
}

/** A field's error message, for inputs that aren't one of the components above. */
export function FieldError({ name }: { name: string }) {
  const error = useContext(ErrorsContext)[name];
  return error ? (
    <p id={`${name}-error`} role="alert" className="text-sm text-iron">
      {error}
    </p>
  ) : null;
}
