import { useTranslation } from 'react-i18next';
import { partName } from '@/utils/partName';
import type { HardwareComponent } from '@/utils/HardwareManager';
import { REQUIRED_SLOTS, slotColor, type SlotType, type WorkbenchCase } from './partTokens';
import { CaseArtwork } from './machine/CaseArtwork';
import { hasBuiltInScreen } from './machine/caseArt';
import { BAY_SLOTS, partArt } from './machine/partArt';

interface MachinePreviewProps {
  selected: Partial<Record<SlotType, HardwareComponent>>;
  selectedCase: WorkbenchCase | null;
  ghost?: { slot: SlotType; component?: HardwareComponent; caseItem?: WorkbenchCase } | null;
  onClearSlot: (slot: SlotType) => void;
  onSelectSlot?: (slot: SlotType) => void;
  modelName?: string;
}

/**
 * One stage: the chassis artwork of the chosen case (opened as soon as parts are
 * installed) plus a clear parts bay listing every internal slot.
 * Purely presentational — no game logic.
 */
export const MachinePreview = ({
  selected,
  selectedCase,
  ghost,
  onClearSlot,
  onSelectSlot,
  modelName,
}: MachinePreviewProps) => {
  const { t } = useTranslation(['ui', 'hardware']);

  const ghostSlot = ghost?.slot;
  const effectiveCase = selectedCase ?? (ghostSlot === 'case' ? ghost?.caseItem ?? null : null);
  const isGhostCase = !selectedCase && ghostSlot === 'case';

  const part = (slot: SlotType) => selected[slot] ?? (ghostSlot === slot ? ghost?.component : undefined);
  const isGhost = (slot: SlotType) => !selected[slot] && ghostSlot === slot;

  const display = part('display');
  // The RF modulator only plugs the computer into the family television.
  const television = display?.name === 'RF Modulator';
  const monitor = !!display && !television;
  const noMonitor = hasBuiltInScreen(effectiveCase?.id) ? 'builtInScreen' : television ? 'television' : 'noDisplay';
  const fullyBuilt = REQUIRED_SLOTS.every((s) => (s === 'case' ? !!selectedCase : !!selected[s]));
  const hasInternals = BAY_SLOTS.some((s) => !!selected[s]);

  const title = (modelName || t('ui:development.workbench.boot.unnamed')).slice(0, 16).toUpperCase();

  return (
    <div className="w-full space-y-3">
      <CaseArtwork caseItem={effectiveCase} view={hasInternals ? 'open' : 'closed'} monitor={monitor} isGhost={isGhostCase} />

      {/* screen status */}
      <p className="text-center text-xs uppercase tracking-widest">
        {monitor ? (
          <span className="text-[hsl(var(--screen-phosphor))]">
            {fullyBuilt ? `${title} ${t('ui:development.workbench.boot.ready')}` : title}
          </span>
        ) : (
          <span className="text-muted-foreground">{t(`ui:development.workbench.${noMonitor}`)}</span>
        )}
      </p>

      {/* parts bay */}
      <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
        {BAY_SLOTS.map((slot) => {
          const component = part(slot);
          const installed = !!selected[slot];
          const label = component ? partName(t, component.name) : t(`ui:development.workbench.slots.${slot}`);

          return (
            <button
              key={slot}
              type="button"
              onClick={installed ? () => onClearSlot(slot) : () => onSelectSlot?.(slot)}
              title={label}
              aria-label={label}
              className="flex flex-col items-center gap-1 overflow-hidden rounded-sm border pb-1.5 transition-colors disabled:cursor-default"
              style={{
                borderColor: slotColor(slot, component ? 0.9 : 0.35),
                background: component ? slotColor(slot, 0.12) : 'transparent',
                borderStyle: component ? 'solid' : 'dashed',
                opacity: isGhost(slot) ? 0.6 : 1,
              }}
            >
              <img
                src={partArt(slot, component)}
                alt=""
                width={320}
                height={320}
                className={`aspect-square w-full ${component ? '' : 'opacity-30 grayscale'}`}
              />
              <span className="line-clamp-3 w-full hyphens-auto break-words max-[374px]:tracking-tighter text-center font-scene text-xs leading-tight font-medium text-muted-foreground">
                {label}
              </span>
            </button>
          );
        })}
      </div>

      <p className="text-center text-xs uppercase tracking-widest text-muted-foreground">
        {hasInternals
          ? t('ui:development.workbench.removeHint')
          : t('ui:development.workbench.machineTitle')}
      </p>
    </div>
  );
};
