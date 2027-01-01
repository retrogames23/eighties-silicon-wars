import { useTranslation } from 'react-i18next';
import { Coins, Scale, Rocket } from 'lucide-react';
import { Button } from '@/components/ui/button';

import type { PresetKind } from '@/lib/game/QuickBuild';

interface QuickBuildPresetsProps {
  onApply: (kind: PresetKind) => void;
  /** So viele Geräte kann die Kasse bauen, wenn der Schnellbau ihretwegen sparen musste. */
  savedFor: number | null;
}

export const QuickBuildPresets = ({ onApply, savedFor }: QuickBuildPresetsProps) => {
  const { t } = useTranslation(['ui']);
  const presets: { kind: PresetKind; icon: typeof Coins }[] = [
    { kind: 'budget', icon: Coins },
    { kind: 'balanced', icon: Scale },
    { kind: 'highend', icon: Rocket },
  ];

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs text-muted-foreground mr-1">
        {t('ui:development.workbench.presets.label')}
      </span>
      {presets.map(({ kind, icon: Icon }) => (
        <Button
          key={kind}
          size="sm"
          variant="outline"
          className="border bg-card min-h-[44px]"
          onClick={() => onApply(kind)}
        >
          <Icon className="w-4 h-4 mr-2" />
          {t(`ui:development.workbench.presets.${kind}`)}
        </Button>
      ))}
      {savedFor !== null && (
        <p role="status" className="basis-full text-sm text-muted-foreground">
          {t('ui:development.workbench.presets.saved', { count: savedFor })}
        </p>
      )}
    </div>
  );
};
