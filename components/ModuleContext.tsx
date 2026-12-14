'use client';

import { usePathname } from 'next/navigation';
import { createContext, useContext, useEffect, useState } from 'react';
import { activeModule, type ModuleKey } from '@/lib/nav';

type Ctx = { hint: ModuleKey | null; setHint: (k: ModuleKey | null) => void };
const ModuleCtx = createContext<Ctx>({ hint: null, setHint: () => {} });

/** Holds which module the page says it belongs to, for pages whose address can't tell. */
export function ModuleProvider({ children }: { children: React.ReactNode }) {
  const [hint, setHint] = useState<ModuleKey | null>(null);
  return <ModuleCtx.Provider value={{ hint, setHint }}>{children}</ModuleCtx.Provider>;
}

/** The module the current page belongs to. */
export function useActiveModule(): ModuleKey {
  const path = usePathname();
  const { hint } = useContext(ModuleCtx);
  return activeModule(path, hint);
}

/**
 * Put on a page whose address is shared between modules (a quote and an invoice both live at
 * /books/<id>), so the top bar and side menu show the right module.
 */
export function ModuleHint({ module }: { module: ModuleKey }) {
  const { setHint } = useContext(ModuleCtx);
  useEffect(() => {
    setHint(module);
    return () => setHint(null);
  }, [module, setHint]);
  return null;
}
