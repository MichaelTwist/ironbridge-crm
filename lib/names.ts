/** Splits a typed full name into first and last name for a new contact. */
export function splitName(full: string): { first_name: string; last_name: string } {
  const parts = full.trim().replace(/\s+/g, ' ').split(' ').filter(Boolean);
  if (parts.length === 0) return { first_name: 'Unknown', last_name: 'Unknown' };
  if (parts.length === 1) return { first_name: parts[0]!.slice(0, 100), last_name: '(not given)' };
  return { first_name: parts[0]!.slice(0, 100), last_name: parts.slice(1).join(' ').slice(0, 100) };
}
