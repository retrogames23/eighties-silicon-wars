import { formatCurrency } from "@/lib/formatters";
import { useTranslation } from 'react-i18next';
import { Lock, Check } from 'lucide-react';
import { slotColor, type SlotType } from './partTokens';

interface PartTileProps {
  slot: SlotType;
  name: string;
  description?: string;
  cost: number;
  /** Ein Balken ohne Beschriftung oder mehrere mit Namen und Zahl (0..100). */
  ratings: { label?: string; value: number }[];
  available: boolean;
  /** Warum das Teil gesperrt ist, obwohl es das schon gibt. */
  locked?: string;
  availableYear?: number;
  availableQuarter?: number;
  selected: boolean;
  highlight?: boolean;
  onPick: () => void;
  onHoverStart: () => void;
  onHoverEnd: () => void;
}

const SEGMENTS = 5;

/** Single clickable part card with a mini performance bar and cost chip. */
export const PartTile = ({
  slot, name, description, cost, ratings, available, locked, availableYear, availableQuarter,
  selected, highlight, onPick, onHoverStart, onHoverEnd,
}: PartTileProps) => {
  const { t } = useTranslation(['ui', 'hardware']);

  return (
    <button
      type="button"
      disabled={!available}
      onClick={onPick}
      onMouseEnter={onHoverStart}
      onMouseLeave={onHoverEnd}
      onFocus={onHoverStart}
      onBlur={onHoverEnd}
      className={`relative w-full min-h-[44px] text-left p-3 rounded-lg border transition-all
        ${!available
          ? 'border-border/40 bg-muted/10 opacity-80 cursor-not-allowed'
          : selected
            ? 'border-neon-green bg-neon-green/10 shadow-[0_0_12px_hsl(var(--neon-green)/0.25)]'
            : 'border-terminal-green/30 bg-card/10 hover:border-terminal-green/60 hover:bg-card/30'}
        ${highlight ? 'ring-2 ring-amber/60' : ''}`}
      style={{ borderLeftWidth: 4, borderLeftColor: slotColor(slot, available ? 0.9 : 0.3) }}
    >
      <div className={`flex items-start justify-between gap-2 ${!available ? 'mt-4' : ''}`}>
        <div className="min-w-0">
          <span className="block font-semibold break-words text-sm text-foreground">{name}</span>
          {description && (
            <span className="block text-xs text-muted-foreground line-clamp-2">{description}</span>
          )}
        </div>
        <span className="flex shrink-0 items-center gap-1 text-xs text-amber">
          {selected && available && <Check className="h-4 w-4 text-neon-green" />}
          {formatCurrency(cost)}
        </span>
      </div>

      {ratings.map(({ label, value }, row) => (
        <div key={row} className="mt-2 flex items-center gap-1">
          {label && <span className="w-[5.5rem] shrink-0 text-xs text-muted-foreground">{label}</span>}
          {Array.from({ length: SEGMENTS }).map((_, i) => (
            <span
              key={i}
              className="h-1.5 flex-1 rounded-sm"
              style={{ backgroundColor: slotColor(slot, i < Math.round(Math.min(100, Math.max(0, value)) / 100 * SEGMENTS) ? 0.9 : 0.18) }}
            />
          ))}
          {label && <span className="w-7 shrink-0 text-right text-xs">{value}</span>}
        </div>
      ))}

      {!available && (
        <span className="absolute top-2 right-2 flex items-center gap-1 text-xs text-amber">
          <Lock className="w-3 h-3" />
          {locked ?? t('hardware:availability.availableAt', { year: availableYear, quarter: availableQuarter || 1 })}
        </span>
      )}
    </button>
  );
};
