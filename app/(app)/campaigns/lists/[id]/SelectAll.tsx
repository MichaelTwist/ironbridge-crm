'use client';

/** Ticks or clears every contact checkbox in the form it sits in. */
export function SelectAll() {
  const set = (on: boolean) => (e: React.MouseEvent<HTMLButtonElement>) => {
    const form = e.currentTarget.form;
    form
      ?.querySelectorAll<HTMLInputElement>('input[name="contact_id"]')
      .forEach((box) => (box.checked = on));
  };
  return (
    <span className="flex gap-3 text-sm">
      <button
        type="button"
        onClick={set(true)}
        className="min-h-9 text-network underline underline-offset-4"
      >
        Tick all shown
      </button>
      <button
        type="button"
        onClick={set(false)}
        className="min-h-9 text-network underline underline-offset-4"
      >
        Clear
      </button>
    </span>
  );
}
