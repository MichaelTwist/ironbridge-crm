'use client';

import { quietButton } from './ui';

/** Opens the browser's print dialog, where "Save as PDF" makes the PDF to send. */
export function PrintButton({ children = 'Print or save as PDF' }: { children?: string }) {
  return (
    <button type="button" className={quietButton} onClick={() => window.print()}>
      {children}
    </button>
  );
}
