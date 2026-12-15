import 'server-only';
import type { PostgrestError } from '@supabase/supabase-js';
import { revalidatePath } from 'next/cache';
import { notFound, redirect } from 'next/navigation';
import type { ZodType } from 'zod';
import { canWriteIn, requireSession, type AccessModule, type Session } from '@/lib/auth/session';
import { supabaseServer } from '@/lib/supabase/server';

/**
 * Server helpers for the process map screens: who may read or change maps (the Delivery module;
 * the database checks the same), and running a change that comes back with a plain message.
 */
export const db = supabaseServer;

export async function getAccess(): Promise<Session> {
  return requireSession();
}
export const canRead = (s: Session, m: AccessModule) => s.modules[m] !== 'none';
export const canWrite = (s: Session, m: AccessModule) => s.canWrite && canWriteIn(s, m);
/** For pages: the session, or "not found" for someone without access to the module. */
export async function needRead(m: AccessModule): Promise<Session> {
  const s = await requireSession();
  if (!canRead(s, m)) notFound();
  return s;
}

export class DbError extends Error {
  constructor(
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}

/** Plain words for a database refusal; the map functions write their own messages. */
export function friendly(error: Pick<PostgrestError, 'message'> & { code?: string }): string {
  if (error.code === '42501') return 'Your access can’t make this change.';
  if (error.code === '23505') return 'That already exists.';
  if (error.code === '23514') return 'Some of the details aren’t allowed: please check them.';
  if (error.code === '23503') return 'That refers to something that no longer exists.';
  if (error.code === 'P0001' || error.code === 'P0002') return error.message;
  return 'We couldn’t save that just now. Try again in a moment.';
}

export function must<T>(res: { data: T | null; error: PostgrestError | null }): T {
  if (res.error) {
    console.error(`[db] maps: ${res.error.code} ${res.error.message}`);
    throw new DbError(friendly(res.error), res.error.code);
  }
  return res.data as T;
}

function values(form: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of form.entries()) {
    if (k.startsWith('$')) continue;
    out[k] = typeof v === 'string' ? (v.trim() === '' ? null : v.trim()) : v;
  }
  return out;
}

export function parse<T>(schema: ZodType<T>, form: FormData | Record<string, unknown>): T {
  const r = schema.safeParse(form instanceof FormData ? values(form) : form);
  if (!r.success) {
    const i = r.error.issues[0];
    throw new DbError(
      i
        ? `${i.path.length ? `${String(i.path[0]).replace(/_/g, ' ')}: ` : ''}${i.message}`
        : 'Please check the form.',
    );
  }
  return r.data;
}

/** Runs a change, then sends the person on (or back with a plain message in ?error=). */
export async function attempt(back: string, fn: () => Promise<string | void>): Promise<never> {
  const session = await requireSession();
  let to: string | void;
  try {
    if (!session.canWrite) throw new DbError('Your role can view records but not change them.');
    to = await fn();
  } catch (e) {
    const msg = e instanceof DbError ? e.message : 'Something went wrong. Try again in a moment.';
    if (!(e instanceof DbError)) console.error('[maps]', e);
    redirect(`${back}${back.includes('?') ? '&' : '?'}error=${encodeURIComponent(msg)}`);
  }
  revalidatePath('/', 'layout');
  redirect(to ?? back);
}
