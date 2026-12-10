'use client';

import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { fieldClass, primaryButton } from '@/components/ui';
import { ask } from './actions';

function Submit() {
  const { pending } = useFormStatus();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="submit" className={primaryButton} disabled={pending}>
        {pending ? 'Looking…' : 'Ask'}
      </button>
      {pending && (
        <p role="status" className="text-sm text-muted">
          Reading the CRM. This usually takes a few seconds.
        </p>
      )}
    </div>
  );
}

export function AskForm({ initial }: { initial: string }) {
  const [state, act] = useActionState(ask, null);
  const error = state?.fieldErrors?.question;
  return (
    <form action={act} className="space-y-3">
      {state?.error && (
        <p role="alert" className="rounded-tile bg-iron-soft px-3 py-2 text-sm text-iron">
          {state.error}
        </p>
      )}
      <label htmlFor="question" className="text-sm font-medium">
        Your question
      </label>
      <textarea
        id="question"
        name="question"
        rows={3}
        maxLength={2000}
        required
        key={state?.values?.question ?? initial}
        defaultValue={state?.values?.question ?? initial}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? 'question-error' : undefined}
        placeholder="For example: what's behind plan this week?"
        className={fieldClass}
      />
      {error && (
        <p id="question-error" className="text-sm text-iron">
          {error}
        </p>
      )}
      <Submit />
    </form>
  );
}
