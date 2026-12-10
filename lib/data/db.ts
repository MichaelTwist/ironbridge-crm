import 'server-only';
import type { PostgrestError } from '@supabase/supabase-js';
import type { FormState } from '@/lib/schemas';

/** A database refusal in plain words. Details stay in the server log, never on screen. */
export function dbErrorState(error: PostgrestError, what: string): FormState {
  console.error(`[db] ${what}: ${error.code} ${error.message}`);
  if (error.code === '42501') return { error: "Your role can't make this change." };
  if (error.code === '23505') return { error: 'That already exists.' };
  if (error.code === '23503')
    return { error: 'A linked record no longer exists. Reload and try again.' };
  if (error.code === '23514' || error.code === '22001' || error.code === '22P02')
    return { error: 'Some details were not accepted. Check the fields and try again.' };
  return { error: `We couldn't save the ${what} just now. Try again in a moment.` };
}

/** For pages: a failed read is an error page, never an empty list that looks like "no data". */
export function must<D>(
  result: { data: D; error: PostgrestError | null },
  what: string,
): [D] extends [unknown[] | null] ? NonNullable<D> : D {
  if (result.error) throw new Error(`Could not load ${what} (${result.error.code})`);
  return result.data as never;
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

/** Escapes a search term for a PostgREST ilike filter, so commas and wildcards stay literal. */
export function ilikeTerm(q: string): string {
  const cleaned = q
    .trim()
    .slice(0, 100)
    .replace(/[\\%_]/g, (c) => `\\${c}`)
    .replace(/[,()"]/g, ' ');
  return `%${cleaned}%`;
}
