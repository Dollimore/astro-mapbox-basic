import { ICON_PATHS, type IconName } from './iconPaths.js';

export type IconProps = { name: IconName; size?: number };

/** A filled glyph from iconPaths.ts. Decorative: the label next to it carries the meaning. */
export function Icon({ name, size = 16 }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      fillRule="evenodd"
      aria-hidden="true"
      focusable="false"
    >
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}
