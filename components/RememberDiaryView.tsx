'use client';

import { useEffect } from 'react';

/** Remembers the last diary view on this device, so the diary opens the way you left it. */
export function RememberDiaryView({ view }: { view: string }) {
  useEffect(() => {
    document.cookie = `diary_view=${view}; path=/; max-age=31536000; samesite=lax; secure`;
  }, [view]);
  return null;
}
