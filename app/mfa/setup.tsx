'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { setupAction } from './actions';

const field =
  'mt-1 w-full rounded-tile border border-line bg-surface px-4 py-3 text-base text-charcoal aria-[invalid=true]:border-iron';
const button =
  'mt-4 min-h-12 w-full rounded-full bg-network px-6 py-3 font-semibold text-on-accent hover:bg-network-bright';
const quiet =
  'inline-flex min-h-12 items-center rounded-full border border-line px-5 text-sm text-charcoal hover:border-muted';

/** First-time set-up: a button creates the key; the QR code and key then stay until it works. */
export function MfaSetup({ next }: { next: string | null }) {
  const [current, act, pending] = useActionState(setupAction, null);
  const [copied, setCopied] = useState(false);
  const intro = useRef<HTMLParagraphElement>(null);
  const factorId = current?.stage === 'scan' ? current.factorId : null;

  // When the QR code appears, move focus to its instructions so keyboard and screen-reader users
  // aren't left at the top of the page. A wrong code keeps focus on the code field.
  useEffect(() => {
    if (factorId) intro.current?.focus();
  }, [factorId]);

  if (current?.stage !== 'scan') {
    return (
      <form action={act} className="mt-4">
        <input type="hidden" name="intent" value="start" />
        <p className="text-sm text-muted">
          You&apos;ll need an authenticator app on your phone, for example Microsoft Authenticator,
          Google Authenticator or 1Password.
        </p>
        {current?.stage === 'error' && (
          <p role="alert" className="mt-3 text-sm text-iron">
            {current.message}
          </p>
        )}
        <button type="submit" disabled={pending} className={button}>
          Set up authenticator app
        </button>
      </form>
    );
  }

  const grouped = current.secret.match(/.{1,4}/g)?.join(' ') ?? current.secret;

  return (
    <>
      <p ref={intro} tabIndex={-1} className="mt-2 text-sm text-muted outline-none">
        Scan this with your authenticator app, then enter the 6-digit code it shows.
      </p>
      <img
        src={current.qr}
        alt="QR code for your authenticator app"
        width={231}
        height={231}
        style={{ imageRendering: 'pixelated' }}
        className="mt-4 rounded-tile bg-surface"
      />
      <a href={current.uri} className={`${quiet} mt-4 lg:hidden`}>
        On this phone? Open in authenticator app
      </a>
      <label htmlFor="totp-key" className="mt-4 block text-sm text-muted">
        Or enter this key
      </label>
      <textarea
        id="totp-key"
        readOnly
        rows={2}
        value={grouped}
        className="mt-1 w-full resize-none rounded-tile border border-line bg-surface px-4 py-3 font-mono text-sm break-all text-charcoal"
      />
      <div className="mt-2 flex items-center gap-3">
        <button
          type="button"
          className={quiet}
          onClick={async () => {
            await navigator.clipboard.writeText(current.secret);
            setCopied(true);
          }}
        >
          Copy key
        </button>
        <span role="status" className="text-sm text-muted">
          {copied ? 'Copied' : ''}
        </span>
      </div>
      {current.message && (
        <p role="alert" id="mfa-error" className="mt-3 text-sm text-iron">
          {current.message}
        </p>
      )}
      <form action={act} className="mt-4">
        <input type="hidden" name="intent" value="finish" />
        {next && <input type="hidden" name="next" value={next} />}
        <label htmlFor="code" className="text-sm text-muted">
          6-digit code
        </label>
        <input
          id="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          aria-invalid={current.message ? true : undefined}
          aria-describedby={current.message ? 'mfa-error' : undefined}
          className={field}
        />
        <button type="submit" disabled={pending} className={button}>
          Turn on two-factor sign-in
        </button>
      </form>
    </>
  );
}
