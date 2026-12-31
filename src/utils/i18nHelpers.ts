import { useTranslation } from 'react-i18next';
import { formatters } from '@/lib/i18n';

/**
 * Hook for easy access to economy-specific translations and formatters
 */
export const useEconomyTranslation = () => {
  const { t } = useTranslation(['economy', 'common']);
  
  return {
    t,
    formatCurrency: formatters.currency,
    formatPercentage: formatters.percentage,
    formatNumber: formatters.number,
    
    // Economy-specific formatters with translations
    formatRevenue: (amount: number) => t('economy:revenue.total', { amount }),
    formatProfit: (amount: number) => t('economy:revenue.profit', { amount }),
    formatMargin: (percentage: number) => t('economy:revenue.margin', { percentage }),
    formatUnitsSold: (count: number) => t('economy:units.sold', { count }),
    formatUnitsProduced: (count: number) => t('economy:units.produced', { count }),
    
    // Segment/position labels
    getSegmentLabel: (segment: 'gamer' | 'business' | 'workstation') => 
      t(`economy:segments.${segment}`),
    getPositionLabel: (position: 'budget' | 'midrange' | 'premium') => 
      t(`economy:positions.${position}`),
    getTypeLabel: (type: 'gamer' | 'office') => 
      t(`economy:types.${type}`)
  };
};

/** 0.12 → „+12 %“, −0.05 → „−5 %“. */
export const signedPercent = (value: number): string => {
  const p = Math.round(value * 100);
  return `${p > 0 ? "+" : p < 0 ? "−" : "±"}${Math.abs(p)} %`;
};
