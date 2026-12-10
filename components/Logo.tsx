import { COMPANY_NAME } from '@/lib/brand';

/**
 * The approved light logo, exactly as supplied (05 Brand/01 Logo/Vector, light transparent v1.0).
 * Never recoloured or redrawn. The brand minimum on screen is 240 px wide, so that is the smallest
 * size used here.
 */
export function Logo({ width = 240 }: { width?: number }) {
  const w = Math.max(240, width);
  return (
    // A plain <img>: the SVG is served as a static file, unchanged.
    <img
      src="/brand/ironbridge-logo-light.svg"
      alt={COMPANY_NAME}
      width={w}
      height={Math.round((w * 586) / 1147)}
    />
  );
}
