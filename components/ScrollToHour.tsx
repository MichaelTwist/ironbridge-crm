'use client';

import { useEffect, useRef, type ReactNode } from 'react';

/** A scroll box that opens at the start of the working day, as Outlook does. */
export function ScrollToHour({
  hour,
  hourPx,
  className,
  children,
}: {
  hour: number;
  hourPx: number;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = hour * hourPx - 8;
  }, [hour, hourPx]);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
