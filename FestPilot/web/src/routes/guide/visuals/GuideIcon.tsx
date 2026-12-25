/**
 * Offline-safe icon component for guide visuals.
 *
 * Renders an inline SVG icon instead of relying on the Material Symbols web font.
 * Zero external fetch. Works offline without SW font caching.
 * Preserves accessibility: aria-hidden when decorative, aria-label when meaningful.
 *
 * Usage (drop-in replacement for `<span className="ms">icon_name</span>`):
 *
 *   <GuideIcon name="lunch_dining" size={20} color="#e8a020" />
 *
 * When an icon name is not in the SVG set, renders a simple circle as fallback
 * (never shows raw text names or breaks layout).
 */
import { GUIDE_ICON_PATHS, type IconPathDef } from "./guide-icon-paths";

interface GuideIconProps {
  /** Material Symbols icon name (e.g. "lunch_dining") */
  name: string;
  /** Icon size in px (default: 20) */
  size?: number;
  /** Fill color (default: "currentColor") */
  color?: string;
  /** Accessible label — if set, icon gets role="img" + aria-label; otherwise aria-hidden */
  label?: string;
  /** Additional inline styles */
  style?: React.CSSProperties;
  /** Additional className */
  className?: string;
}

/** Fallback: simple filled circle when icon path is unknown */
const FALLBACK: IconPathDef = {
  d: "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2z",
};

export function GuideIcon({
  name,
  size = 20,
  color = "currentColor",
  label,
  style,
  className,
}: GuideIconProps): JSX.Element {
  const paths = GUIDE_ICON_PATHS[name] ?? FALLBACK;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill={color}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? "img" : undefined}
      className={className}
      style={{
        display: "inline-block",
        verticalAlign: "middle",
        flexShrink: 0,
        ...style,
      }}
    >
      <path d={paths.d} />
      {paths.d2 && <path d={paths.d2} />}
    </svg>
  );
}
