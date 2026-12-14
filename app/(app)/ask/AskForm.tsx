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
        {pending ? 'Working…' : 'Send'}
      </button>
      {pending && (
        <p role="status" className="text-sm text-muted">
          Reading the CRM. This usually takes a few seconds.
        </p>
      )}
    </div>
  );
}

export function AskForm({
  initial,
  conversation,
}: {
  initial: string;
  /** The conversation this continues; none starts a new one. */
  conversation?: string;
}) {
  const [state, act] = useActionState(ask, null);
  const error = state?.fieldErrors?.question;
  return (
    <form action={act} className="space-y-3">
      {conversation && <input type="hidden" name="conversation" value={conversation} />}
      {state?.error && (
        <p role="alert" className="rounded-tile bg-iron-soft px-3 py-2 text-sm text-iron">
          {state.error}
        </p>
      )}
      <label htmlFor="question" className="text-sm font-medium">
        {conversation ? 'Reply or ask a follow-up' : 'Your question'}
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
        placeholder={
          conversation
            ? 'For example: move those to Thursday and draft emails to the people affected'
            : "For example: what's in my diary on Monday?"
        }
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
