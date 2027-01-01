import { useTranslation } from 'react-i18next';
import { chipText } from '@/utils/chipText';
import { partName } from '@/utils/partName';
import { Cpu, Monitor, MemoryStick, Volume2, HardDrive, Package, Tv } from 'lucide-react';
import type { HardwareComponent } from '@/utils/HardwareManager';
import { formatCurrency } from '@/lib/formatters';
import { characterOf } from '@/lib/game/CompetitorAI';
import { ORDINARY_CASE } from '@/lib/game/Market';
import { PartTile } from './PartTile';
import { SLOT_ORDER, slotColor, type SlotType, type WorkbenchCase } from './partTokens';

interface PartsShelfProps {
  components: HardwareComponent[];
  cases: WorkbenchCase[];
  activeSlot: SlotType;
  onActiveSlotChange: (slot: SlotType) => void;
  selected: Partial<Record<SlotType, HardwareComponent>>;
  selectedCase: WorkbenchCase | null;
  onPickComponent: (component: HardwareComponent) => void;
  onPickCase: (item: WorkbenchCase) => void;
  onHover: (payload: { slot: SlotType; component?: HardwareComponent; caseItem?: WorkbenchCase } | null) => void;
}

const slotIcon: Record<SlotType, typeof Cpu> = {
  cpu: Cpu,
  gpu: Monitor,
  memory: MemoryStick,
  case: Package,
  sound: Volume2,
  storage: HardDrive,
  display: Tv,
};

const slotLabelKey: Record<SlotType, string> = {
  cpu: 'hardware:types.cpu',
  gpu: 'hardware:types.gpu',
  memory: 'hardware:types.memory',
  case: 'ui:development.workbench.slots.case',
  sound: 'hardware:types.sound',
  storage: 'hardware:types.storage',
  display: 'hardware:types.display',
};

export const PartsShelf = ({
  components, cases, activeSlot, onActiveSlotChange, selected, selectedCase,
  onPickComponent, onPickCase, onHover,
}: PartsShelfProps) => {
  const { t } = useTranslation(['ui', 'hardware']);

  const tiles = activeSlot === 'case'
    ? cases.map(item => (
        <PartTile
          key={item.id}
          slot="case"
          name={item.name}
          description={item.description}
          cost={item.price}
          ratings={[
            { label: t('ui:development.workbench.caseDesign'), value: item.design },
            { label: t('ui:development.workbench.caseQuality'), value: item.quality },
          ]}
          available={item.available !== false}
          availableYear={item.availableFromYear}
          availableQuarter={item.availableFromQuarter}
          selected={selectedCase?.id === item.id}
          onPick={() => item.available !== false && onPickCase(item)}
          onHoverStart={() => onHover({ slot: 'case', caseItem: item })}
          onHoverEnd={() => onHover(null)}
        />
      ))
    : components
        .filter(c => c.type === activeSlot)
        .map(component => (
          <PartTile
            key={component.id}
            slot={activeSlot}
            name={partName(t, component.name)}
            description={component.from ? t(component.royalty ? 'ui:development.workbench.foreignChipRoyalty' : 'ui:development.workbench.foreignChip', { rival: characterOf(component.from)?.name, amount: formatCurrency(component.royalty ?? 0) }) : component.isCustomChip ? chipText(t, component) : t(component.description)}
            cost={component.cost}
            ratings={[{ value: component.performance }]}
            available={component.available}
            locked={component.bound ? t('ui:development.workbench.bound') : undefined}
            availableYear={component.year}
            availableQuarter={component.quarter}
            selected={selected[activeSlot]?.id === component.id}
            highlight={component.name.includes('⭐')}
            onPick={() => component.available && onPickComponent(component)}
            onHoverStart={() => component.available && onHover({ slot: activeSlot, component })}
            onHoverEnd={() => onHover(null)}
          />
        ));

  return (
    <div className="space-y-3">
      <div className="flex sm:flex-wrap gap-2 overflow-x-auto sm:overflow-visible pb-1 -mx-1 px-1">
        {SLOT_ORDER.map(slot => {
          const Icon = slotIcon[slot];
          const isActive = slot === activeSlot;
          const isFilled = slot === 'case' ? !!selectedCase : !!selected[slot];
          return (
            <button
              key={slot}
              type="button"
              onClick={() => onActiveSlotChange(slot)}
              className={`shrink-0 min-h-[44px] px-3 py-2 rounded-md border text-xs  flex items-center gap-2 transition-all
                ${isActive ? 'bg-card/60 border-neon-green text-neon-green' : 'bg-card/10 border-border/40 text-muted-foreground hover:bg-card/30'}`}
            >
              <Icon className="w-4 h-4" style={{ color: slotColor(slot, 0.95) }} />
              <span>{t(slotLabelKey[slot])}</span>
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: isFilled ? 'hsl(var(--neon-green))' : 'hsl(var(--muted-foreground) / 0.4)' }}
              />
            </button>
          );
        })}
      </div>

      {activeSlot === 'case' && <p className="text-xs text-muted-foreground">{t('ui:development.workbench.caseHint', { ordinary: ORDINARY_CASE })}</p>}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[420px] overflow-y-auto pr-1">
        {tiles}
      </div>
    </div>
  );
};
