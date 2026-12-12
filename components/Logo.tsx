import { COMPANY_NAME } from '@/lib/brand';

/**
 * The approved logos, exactly as supplied (05 Brand/01 Logo/Vector, light and dark transparent
 * v1.0). They are separate artworks: the light one on light screens, the dark one on dark screens
 * (globals.css shows the right one). Never recoloured or redrawn. The brand minimum on screen is
 * 240 px wide, so that is the smallest size used here.
 */
export function Logo({ width = 240 }: { width?: number }) {
  const w = Math.max(240, width);
  return (
    // Plain <img>s: the SVGs are served as static files, unchanged.
    <>
      <img
        className="logo-light"
        src="/brand/ironbridge-logo-light.svg"
        alt={COMPANY_NAME}
        width={w}
        height={Math.round((w * 586) / 1147)}
      />
      <img
        className="logo-dark"
        src="/brand/ironbridge-logo-dark.svg"
        alt={COMPANY_NAME}
        width={w}
        height={Math.round((w * 553) / 1191)}
      />
    </>
  );
}
