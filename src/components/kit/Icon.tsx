import { ICON_PATHS, type IconName } from './iconPaths.js';
import './Icon.css';

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg className="kit-icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d={ICON_PATHS[name]} fill="currentColor" fillRule="evenodd" />
    </svg>
  );
}
