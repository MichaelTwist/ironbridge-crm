/**
 * Turns a mobile number as people type it into international form for WhatsApp (+447700900123).
 * UK numbers may be typed starting 07; other countries need their + code. Returns null if it
 * can't be read.
 */
export function toInternational(input: string): string | null {
  const trimmed = input.trim();
  let digits = trimmed.replace(/[\s()-]/g, '');
  if (digits.startsWith('00')) digits = `+${digits.slice(2)}`;
  else if (/^0\d/.test(digits)) digits = `+44${digits.slice(1)}`;
  else if (digits.startsWith('+44') && digits[3] === '0') digits = `+44${digits.slice(4)}`;
  return /^\+[1-9]\d{7,14}$/.test(digits) ? digits : null;
}
