/**
 * Rivet, the Ask Rivet assistant's avatar (concept A, chosen by Mike on 14 Dec 2026). Drawn in the
 * logo's colours but not taken from the logo. Decorative: the name "Rivet" is always shown beside it.
 */
export function RivetAvatar({ size = 32 }: { size?: number }) {
  // A plain <img>: the SVG is a static file.
  return (
    <img src="/brand/rivet-avatar.svg" alt="" width={size} height={size} className="shrink-0" />
  );
}
