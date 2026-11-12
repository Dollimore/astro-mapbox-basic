import './LegendToggle.css';

export type LegendToggleProps = { open: boolean; onToggle: () => void };

/** The narrow-layout legend control. Hidden by CSS at wide widths. */
export function LegendToggle({ open, onToggle }: LegendToggleProps) {
  return (
    <button
      type="button"
      className="glass legend-toggle"
      data-testid="legend-toggle"
      aria-expanded={open}
      aria-controls="legend-slot"
      onClick={onToggle}
    >
      {open ? 'Hide legend' : 'Legend'}
    </button>
  );
}
