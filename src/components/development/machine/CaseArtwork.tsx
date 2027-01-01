import { useTranslation } from 'react-i18next';
import type { WorkbenchCase } from '../partTokens';
import { caseArt } from './caseArt';

export type StageView = 'closed' | 'open';

interface CaseArtworkProps {
  caseItem: WorkbenchCase | null;
  view: StageView;
  /** Whether a monitor belongs to the computer. */
  monitor: boolean;
  /** True while only previewing a hovered case. */
  isGhost?: boolean;
}

/**
 * Painted picture of the chosen chassis.
 * Purely presentational — it mirrors the selected case, no game logic.
 */
export const CaseArtwork = ({ caseItem, view, monitor, isGhost = false }: CaseArtworkProps) => {
  const { t } = useTranslation('ui');
  const src = caseItem ? caseArt(caseItem.id, monitor)[view] : null;

  return (
    <div className="relative overflow-hidden rounded-md border bg-background/60">
      <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_50%_35%,hsl(var(--primary)/0.1),transparent_65%)]" />
      {src ? (
        <div className="relative">
          <img
            key={src}
            src={src}
            alt={t(
              view === 'open'
                ? 'development.workbench.insideAlt'
                : 'development.workbench.artworkAlt',
              { name: caseItem?.name ?? '' }
            )}
            width={1152}
            height={864}
            className={`relative block w-full h-auto object-contain animate-fade-in ${
              isGhost ? 'opacity-50' : 'opacity-100'
            }`}
          />
        </div>
      ) : (
        <div className="relative flex aspect-[4/3] items-center justify-center px-4 text-center">
          <p className="text-xs text-muted-foreground">
            {t('development.workbench.artworkEmpty')}
          </p>
        </div>
      )}
    </div>
  );
};
