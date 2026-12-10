const gbp = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });

/** A pounds amount from the database (numeric arrives as a number or string) for display. */
export function formatGbp(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  return gbp.format(Number(value));
}
