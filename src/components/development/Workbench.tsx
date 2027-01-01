import type { OrderTerms } from "@/lib/game/BigOrders";
import { OrderCheck } from "@/components/development/OrderCheck";
import { PriceGoalPicker } from '@/components/PriceGoalPicker';
import type { GoalPrice, PriceGoal } from '@/lib/game/PriceGoals';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Zap, Wrench, MonitorSmartphone, Gauge } from 'lucide-react';
import type { MarketDevice } from '@/lib/game/Market';
import type { MarketView } from '@/lib/game/MarketView';
import type { HardwareComponent } from '@/utils/HardwareManager';
import { PartsShelf } from './PartsShelf';
import { sfx } from '@/lib/sfx';
import { MachinePreview } from './MachinePreview';
import { StatsPanel } from './StatsPanel';
import type { PresetKind } from '@/lib/game/QuickBuild';
import { QuickBuildPresets } from './QuickBuildPresets';
import { REQUIRED_SLOTS, type SlotType, type WorkbenchCase } from './partTokens';

interface WorkbenchProps {
  components: HardwareComponent[];
  cases: WorkbenchCase[];
  selected: Partial<Record<SlotType, HardwareComponent>>;
  selectedCase: WorkbenchCase | null;
  onPickComponent: (component: HardwareComponent) => void;
  onPickCase: (item: WorkbenchCase) => void;
  onClearSlot: (slot: SlotType) => void;
  onApplyPreset: (kind: PresetKind) => void;
  savedFor: number | null;
  modelName: string;
  onModelNameChange: (value: string) => void;
  sellingPrice: number;
  onPriceChange: (value: number) => void;
  /** null, solange noch kein lauffähiges Gerät auf dem Tisch steht. */
  offers: Record<PriceGoal, GoalPrice> | null;
  priceGoal?: PriceGoal;
  onGoal: (goal: PriceGoal) => void;
  order?: OrderTerms;
  /** Markenbild der Firma. */
  image?: number;
  minPrice: number;
  maxPrice: number;
  totalCost: number;
  unitCost: number;
  developmentCost: number;
  cash: number;
  performance: number;
  eraScore: number;
  /** Beginn der fortgesetzten Familie (Altlasten). */
  device: MarketDevice;
  market: MarketView;
  currentYear: number;
  currentQuarter: number;
  canFinish: boolean;
  onFinish: () => void;
}

export const Workbench = (props: WorkbenchProps) => {
  const { t } = useTranslation(['ui', 'hardware']);
  const [activeSlot, setActiveSlot] = useState<SlotType>('cpu');
  const [ghost, setGhost] = useState<{ slot: SlotType; component?: HardwareComponent; caseItem?: WorkbenchCase } | null>(null);

  const delta = useMemo(() => {
    if (!ghost) return null;
    const current = props.selected[ghost.slot];
    if (ghost.slot === 'case' && ghost.caseItem) {
      return { performance: 0, cost: ghost.caseItem.price - (props.selectedCase?.price ?? 0) };
    }
    if (!ghost.component) return null;
    return {
      performance: ghost.component.performance - (current?.performance ?? 0),
      cost: ghost.component.cost - (current?.cost ?? 0),
    };
  }, [ghost, props.selected, props.selectedCase]);

  const missingSlots = REQUIRED_SLOTS.filter(slot =>
    slot === 'case' ? !props.selectedCase : !props.selected[slot]
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Zuerst der kürzeste Weg zu einem fertigen Gerät. */}
      <div className="lg:col-span-12"><QuickBuildPresets onApply={props.onApplyPreset} savedFor={props.savedFor} /></div>

      {/* Live machine — sticky on mobile so it stays visible while picking parts */}
      <Card className="border bg-card order-1 lg:order-2 lg:col-span-4">
        <CardHeader className="px-3 pb-2 sm:px-6">
          <CardTitle className="text-foreground flex items-center gap-2 text-base">
            <MonitorSmartphone className="w-4 h-4" />
            {t('ui:development.workbench.machineTitle')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 px-3 sm:px-6">
          <MachinePreview
            selected={props.selected}
            selectedCase={props.selectedCase}
            ghost={ghost}
            onClearSlot={props.onClearSlot}
            onSelectSlot={setActiveSlot}
            modelName={props.modelName}
          />

          <div className="space-y-2">
            <Label htmlFor="wb-name" className="text-xs text-muted-foreground">
              {t('ui:development.workbench.nameLabel')}
            </Label>
            <Input
              id="wb-name"
              value={props.modelName}
              onChange={(e) => props.onModelNameChange(e.target.value)}
              placeholder={t('ui:development.workbench.namePlaceholder')}
              className="bg-background border-terminal-green/30 focus:border-terminal-green"
            />
            {props.offers && (
              <PriceGoalPicker
                offers={props.offers} goal={props.priceGoal} onGoal={props.onGoal} device={props.device}
                year={props.currentYear} quarter={props.currentQuarter} image={props.image}
              />
            )}
            <Label htmlFor="wb-price" className="text-xs text-muted-foreground">
              {t('ui:price.goals.manualPrice')}
            </Label>
            <div className="flex items-center gap-2">
              <span className="text-terminal-green">$</span>
              <Input
                id="wb-price"
                type="number"
                value={props.sellingPrice || ''}
                onChange={(e) => props.onPriceChange(parseInt(e.target.value) || 0)}
                className="bg-background border-terminal-green/30 focus:border-terminal-green"
              />
            </div>
          </div>

          {props.order && props.offers && <OrderCheck order={props.order} device={props.device} />}
          <Button
            onClick={props.onFinish}
            disabled={!props.canFinish}
            className="w-full min-h-[44px]"
          >
            <Zap className="w-4 h-4 mr-2" />
            {t('ui:development.workbench.buildButton')}
          </Button>
          {missingSlots.length > 0 && (
            <p className="text-xs text-amber text-center">
              {t('ui:development.workbench.missingParts', {
                parts: missingSlots.map(s => t(`ui:development.workbench.slots.${s}`)).join(', '),
              })}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Parts shelf */}
      <Card className="border bg-card order-2 lg:order-1 lg:col-span-5">
        <CardHeader className="pb-2">
          <CardTitle className="text-foreground flex items-center gap-2 text-base">
            <Wrench className="w-4 h-4" />
            {t('ui:development.workbench.shelfTitle')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <PartsShelf
            components={props.components}
            cases={props.cases}
            activeSlot={activeSlot}
            onActiveSlotChange={setActiveSlot}
            selected={props.selected}
            selectedCase={props.selectedCase}
            onPickComponent={(c) => { sfx.click(); props.onPickComponent(c); }}
            onPickCase={(c) => { sfx.click(); props.onPickCase(c); }}
            onHover={setGhost}
          />
        </CardContent>
      </Card>

      {/* Stats */}
      <Card className="border bg-card order-3 lg:col-span-3">
        <CardHeader className="pb-2">
          <CardTitle className="text-foreground flex items-center gap-2 text-base">
            <Gauge className="w-4 h-4" />
            {t('ui:development.workbench.statsTitle')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <StatsPanel
            selected={props.selected}
            selectedCase={props.selectedCase}
            performance={props.performance}
            eraScore={props.eraScore}
            device={props.device}
            market={props.market}
            totalCost={props.totalCost}
            unitCost={props.unitCost}
            developmentCost={props.developmentCost}
            cash={props.cash}
            sellingPrice={props.sellingPrice}
            minPrice={props.minPrice}
            maxPrice={props.maxPrice}
            delta={delta}
          />
        </CardContent>
      </Card>
    </div>
  );
};
