import { formatCurrency, formatPercent } from "@/lib/formatters";
import { useTranslation } from 'react-i18next';
import { partName } from '@/utils/partName';
import { ArrowUp, ArrowDown } from 'lucide-react';
import type { HardwareComponent } from '@/utils/HardwareManager';
import { activeSegments } from '@/lib/game/Review';
import type { MarketDevice, MarketSegment } from '@/lib/game/Market';
import type { MarketView } from '@/lib/game/MarketView';
import { GUI_YEAR } from '@/lib/game/ParadigmEvents';
import { EconomyModel } from '@/components/EconomyModel';
import { slotColor, type SlotType, type WorkbenchCase } from './partTokens';

interface StatsPanelProps {
  selected: Partial<Record<SlotType, HardwareComponent>>;
  selectedCase: WorkbenchCase | null;
  performance: number;
  eraScore: number;
  /** Der Entwurf, wie ihn Markt und Testbericht sehen. */
  device: MarketDevice;
  market: MarketView;
  totalCost: number;
  /** Materialkosten beim Verkauf in diesem Quartal. */
  unitCost: number;
  /** Einmalige Entwicklungskosten, fällig beim Start. */
  developmentCost: number;
  cash: number;
  sellingPrice: number;
  suggestedPrice: number;
  minPrice: number;
  maxPrice: number;
  delta?: { performance: number; cost: number } | null;
}

const AUDIENCE_COLOR = { gamer: 'gpu', business: 'memory', workstation: 'cpu' } as const;

const Ring = ({ value, label }: { value: number; label: string }) => {
  const r = 34;
  const c = 2 * Math.PI * r;
  const pct = Math.min(100, Math.max(0, value));
  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 90 90" className="w-24 h-24">
        <circle cx="45" cy="45" r={r} fill="none" stroke="hsl(var(--muted-foreground) / 0.2)" strokeWidth="8" />
        <circle
          cx="45" cy="45" r={r} fill="none"
          stroke="hsl(var(--neon-green))" strokeWidth="8" strokeLinecap="round"
          strokeDasharray={`${(pct / 100) * c} ${c}`}
          transform="rotate(-90 45 45)"
          className="transition-all duration-300"
        />
        <text x="45" y="50" textAnchor="middle" className="fill-neon-green" fontSize="18">{pct}</text>
      </svg>
      <span className="text-xs text-muted-foreground">{label}</span>
    </div>
  );
};

export const StatsPanel = ({
  selected, selectedCase, performance, eraScore, device, market, totalCost, unitCost, developmentCost, cash, sellingPrice,
  suggestedPrice, minPrice, maxPrice, delta,
}: StatsPanelProps) => {
  const { t } = useTranslation(['ui', 'hardware', 'reports', 'reviews']);

  const costParts: { slot: SlotType; cost: number; name: string }[] = [
    ...(Object.entries(selected) as [SlotType, HardwareComponent][])
      .filter(([, c]) => !!c)
      .map(([slot, c]) => ({ slot, cost: c.cost, name: partName(t, c.name) })),
    ...(selectedCase ? [{ slot: 'case' as SlotType, cost: selectedCase.price, name: selectedCase.name }] : []),
  ];

  // Preis, der alles deckt, was ein Verkauf kostet: Teile, Fertigung, Versand, Vertrieb und Verwaltung.
  const salesCost = Math.round(EconomyModel.breakEvenPrice(unitCost, market.year));
  const margin = totalCost > 0 ? Math.round(((sellingPrice - salesCost) / salesCost) * 100) : 0;
  const priceRatio = maxPrice > minPrice
    ? Math.min(1, Math.max(0, (sellingPrice - minPrice) / (maxPrice - minPrice)))
    : 0;

  /** Was diese Käufer stört, und ein Jahr im Voraus, was sie bald stören wird. */
  const notesFor = (segment: MarketSegment): string[] => {
    const reasons = (year: number) => EconomyModel.appealBreakdown(device, segment, year, market.quarter).deductions;
    const now = reasons(market.year).map(d => t(`reviews:deduction.${d.reason}`));
    const soon = market.year === GUI_YEAR - 1 && reasons(GUI_YEAR).some(d => d.reason === 'gui');
    return soon ? [...now, t('ui:development.workbench.stats.fromGuiYear', { reason: t('reviews:deduction.gui') })] : now;
  };

  // Dieselben Regeln wie im Verkauf, mit der Konkurrenz von heute.
  const audiences = activeSegments(market.year, market.quarter).map(segment => ({
    segment, notes: selected.cpu && selected.memory ? notesFor(segment) : [], value: totalCost > 0 && sellingPrice > 0 ? Math.round(100 * market.interest(device, segment)) : 0,
  }));

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-around">
        <Ring value={performance} label={t('ui:development.workbench.stats.performance')} />
        <Ring value={eraScore} label={t('ui:development.workbench.stats.eraScore')} />
      </div>

      {delta && (delta.performance !== 0 || delta.cost !== 0) && (
        <div className="flex items-center justify-center gap-4 text-xs">
          <span className={delta.performance >= 0 ? 'text-neon-green' : 'text-destructive'}>
            {delta.performance >= 0 ? <ArrowUp className="inline w-3 h-3" /> : <ArrowDown className="inline w-3 h-3" />}
            {' '}{t('ui:development.workbench.stats.performance')} {delta.performance > 0 ? '+' : ''}{delta.performance}
          </span>
          <span className={delta.cost <= 0 ? 'text-neon-green' : 'text-amber'}>
            {delta.cost > 0 ? '+' : ''}{formatCurrency(delta.cost)}
          </span>
        </div>
      )}

      {/* Stacked cost bar */}
      <div>
        <div className="flex justify-between text-xs mb-1">
          <span className="text-muted-foreground">{t('ui:development.workbench.stats.cost')}</span>
          <span className="text-amber">{formatCurrency(totalCost)}</span>
        </div>
        <div className="flex h-3 w-full rounded overflow-hidden bg-muted/20">
          {costParts.map(p => (
            <div
              key={p.slot}
              title={`${p.name}: ${formatCurrency(p.cost)}`}
              style={{
                width: totalCost > 0 ? `${(p.cost / totalCost) * 100}%` : '0%',
                backgroundColor: slotColor(p.slot, 0.85),
              }}
            />
          ))}
        </div>
        <p className="text-xs text-muted-foreground mt-1">
          {t('ui:development.workbench.stats.salesCost', { cost: formatCurrency(salesCost) })}
        </p>
        <div className="flex justify-between text-xs mt-2">
          <span className="text-muted-foreground">{t('ui:development.workbench.stats.developmentCost')}</span>
          <span className={`${developmentCost > cash ? 'text-destructive' : 'text-amber'}`}>
            {formatCurrency(developmentCost)}
          </span>
        </div>
        {developmentCost > cash && (
          <p className="text-xs text-destructive mt-1">{t('ui:development.workbench.stats.tooExpensive')}</p>
        )}
      </div>

      {/* Price / margin */}
      <div>
        <div className="flex justify-between text-xs mb-1">
          <span className="text-muted-foreground">{t('ui:development.workbench.stats.price')}</span>
          <span className="text-neon-cyan">{formatCurrency(sellingPrice)}</span>
        </div>
        <div className="relative h-3 w-full rounded overflow-hidden bg-muted/20">
          <div className="absolute inset-y-0 left-0 w-1/4" style={{ backgroundColor: 'hsl(var(--destructive) / 0.35)' }} />
          <div className="absolute inset-y-0 left-1/4 right-1/4" style={{ backgroundColor: 'hsl(var(--neon-green) / 0.3)' }} />
          <div className="absolute inset-y-0 right-0 w-1/4" style={{ backgroundColor: 'hsl(var(--amber) / 0.3)' }} />
          <div
            className="absolute top-[-3px] w-1 h-[18px] rounded bg-neon-cyan transition-all"
            style={{ left: `calc(${priceRatio * 100}% - 2px)` }}
          />
        </div>
        <div className="flex justify-between text-xs text-muted-foreground mt-1">
          <span>{formatCurrency(minPrice)}</span>
          <span className="text-neon-green">
            {t('ui:development.workbench.stats.margin', { pct: margin })}
          </span>
          <span>{formatCurrency(maxPrice)}</span>
        </div>
        <p className="text-xs text-muted-foreground mt-1">
          {t('ui:development.workbench.stats.recommended', { price: formatCurrency(suggestedPrice) })}
        </p>
      </div>

      {/* Audience match */}
      <div className="space-y-2">
        <span className="text-xs text-muted-foreground">{t('ui:development.workbench.stats.audience')}</span>
        {audiences.map(row => (
          <div key={row.segment}>
          <div className="flex items-center gap-2">
            <span className="text-xs w-24 shrink-0 text-muted-foreground">{t(`reports:segments.${row.segment}`)}</span>
            <div className="flex-1 h-2 rounded bg-muted/20 overflow-hidden">
              <div
                className="h-full transition-all duration-300"
                style={{ width: `${row.value}%`, backgroundColor: slotColor(AUDIENCE_COLOR[row.segment], 0.9) }}
              />
            </div>
            <span className="text-xs w-10 text-right text-muted-foreground">{formatPercent(row.value)}</span>
          </div>
          {row.notes.map(note => <p key={note} className="text-xs text-amber mt-1">{note}</p>)}
          </div>
        ))}
      </div>
    </div>
  );
};
