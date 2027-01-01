import type { OrderTerms } from "@/lib/game/BigOrders";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { 
  ArrowLeft,
} from "lucide-react";
import { TestReport } from "./TestReport";
import { averagePerformance, buildModel, draftDevelopmentCost, draftSpec, draftUnitCost } from '@/lib/game/ModelFactory';
import { usualBuyers, type MarketDevice } from '@/lib/game/Market';
import type { GoalPrice, PriceGoal } from '@/lib/game/PriceGoals';
import type { MarketView } from '@/lib/game/MarketView';
import { rateParts, reviewDevice } from '@/lib/game/Review';
import { newId } from '@/lib/game/Playthrough';
import { HardwareManager, type HardwareComponent } from "@/utils/HardwareManager";
import { useBackLayer } from '@/hooks/useBackLayer';
import { useTranslation } from 'react-i18next';
import { Workbench } from './development/Workbench';
import type { SlotType } from './development/partTokens';
import { quickBuild, type PresetKind } from '@/lib/game/QuickBuild';
import { getComputerCases } from '@/data/computerCases';


// Use HardwareComponent from HardwareManager instead of local Component interface

// Removed duplicate hardware logic - now using HardwareManager

import type { ComputerModel } from '@/types/ComputerModel';
import { adviseFamily, familyOf, familyOutlook, joinFamily, type Owners } from '@/lib/game/Family';
import { FamilyPicker } from './FamilyPicker';

/** Angefangenes Gerät: Wer die Werkstatt verlässt, findet es dort wieder. */
export interface Draft {
  startFamily?: string;
  name: string;
  /** Preis von Hand, falls es kein Ziel gibt. */
  price: number;
  goal?: PriceGoal;
  parts: string[];
  caseId: string | null;
  family: string | null;
}

interface ComputerDevelopmentProps {
  draft: Draft | null;
  onDraft: (draft: Draft) => void;
  onBack: () => void;
  onModelComplete: (model: ComputerModel) => void;
  /** Bisherige Geräte und Besitzer der eigenen Firma, für die Produktfamilien. */
  models: ComputerModel[];
  owners?: Owners;
  /** Familie, die fortgesetzt werden soll; ohne Angabe schlägt das Spiel eine vor. */
  startFamily?: string;
  currentYear: number;
  currentQuarter: number;
  customChips: any[];
  /** Der heutige Markt mit allen Rivalen. */
  market: MarketView;
  /** Preise, Absatz und Gewinn je Preisziel für einen Entwurf. */
  offersOn: (device: MarketDevice & { id: string }) => Record<PriceGoal, GoalPrice>;
  /** Anfrage eines Großkunden, für die der Entwurf taugen könnte. */
  order?: OrderTerms;
  /** Markenbild der Firma. */
  brandImage?: number;
  /** Kontostand — die Entwicklung wird beim Start vollständig bezahlt. */
  cash: number;
}

export const ComputerDevelopment = ({ onBack, onModelComplete, currentYear, currentQuarter, customChips, cash, models, owners, startFamily, draft: saved, onDraft, market, offersOn, order, brandImage }: ComputerDevelopmentProps) => {
  const { t } = useTranslation(['hardware', 'common']);
  const computerCases = getComputerCases(t, currentYear, currentQuarter);
  
  // Ein Nachfolger beginnt neu, außer der Entwurf gehört schon zu ihm.
  const draft = saved?.startFamily === startFamily ? saved : null;
  const [modelName, setModelName] = useState(draft?.name ?? '');
  const [manualPrice, setManualPrice] = useState(draft?.price ?? 0);
  const [priceGoal, setPriceGoal] = useState<PriceGoal | undefined>(draft ? draft.goal : 'profit');
  const [currentStep, setCurrentStep] = useState<'build' | 'testreport'>('build');
  useEffect(() => { void window.scrollTo(0, 0); }, [currentStep]);
  const [developedModel, setDevelopedModel] = useState<ComputerModel | null>(null);


  // Lade verfügbare Komponenten über zentralen HardwareManager
  const allComponents = HardwareManager.getAvailableComponents(currentYear, currentQuarter, customChips);

  const families = familyOutlook(models, owners, usualBuyers(currentYear, currentQuarter), currentYear, currentQuarter);
  const [family, setFamily] = useState<string | null>(() => draft ? draft.family : startFamily ?? adviseFamily(families));
  const joined = family ? joinFamily(models, family) : null;

  // Ein Nachfolger beginnt mit den Teilen seines Vorgängers.
  const predecessor = startFamily ? models.filter(m => familyOf(m) === startFamily).at(-1) : undefined;
  const [selectedComponents, setSelectedComponents] = useState<HardwareComponent[]>(() => {
    if (draft) return allComponents.filter(c => c.available && draft.parts.includes(c.id));
    if (!predecessor) return [];
    const names = [predecessor.cpu, predecessor.gpu, predecessor.ram, predecessor.sound, ...(predecessor.accessories ?? [])];
    return allComponents.filter(c => c.available && names.includes(c.name));
  });
  const [selectedCase, setSelectedCase] = useState<any>(() => computerCases.find(c => c.available && c.id === (draft ? draft.caseId : predecessor?.case?.id)) ?? null);

  useEffect(() => {
    onDraft({ startFamily, name: modelName, price: manualPrice, goal: priceGoal, parts: selectedComponents.map(c => c.id), caseId: selectedCase?.id ?? null, family });
  }, [onDraft, startFamily, modelName, manualPrice, priceGoal, selectedComponents, selectedCase, family]);
  useBackLayer(currentStep === 'testreport', () => setCurrentStep('build'));

  const totalCost = selectedComponents.reduce((sum, comp) => sum + comp.cost, 0) + (selectedCase?.price || 0);
  // Dasselbe zu den Preisen, mit denen die Runde rechnet; ohne gewähltes Gehäuse mit einem üblichen.
  const unitCost = draftUnitCost(selectedComponents, selectedCase?.price || 0, currentYear, currentQuarter);
  const averagePerf = averagePerformance(selectedComponents);
  const developmentCost = draftDevelopmentCost(selectedComponents, currentYear, joined !== null);

  // Der Entwurf, wie ihn die Käufer sehen. Werkbank und Testbericht rechnen beide damit.
  const device = { ...draftSpec(selectedComponents), case: selectedCase ?? undefined, releaseYear: currentYear, releaseQuarter: currentQuarter, ...joined };
  const canProceedToCase = selectedComponents.some(c => c.type === 'cpu') && selectedComponents.some(c => c.type === 'memory');
  const score = canProceedToCase ? rateParts(device, currentYear, currentQuarter).score : 0;

  // Je Entwurf eine eigene ID — sonst teilen sich zwei Geräte desselben Quartals
  // Verkäufe, Preisempfehlung und Einstellung.
  const [modelId] = useState(() => newId('model'));
  // Was die Preisziele bei diesem Entwurf heute hießen, neben allen Rivalen und den eigenen Geräten.
  const partsKey = [...selectedComponents.map(c => c.id), selectedCase?.id, family].join("|");
  const offers = useMemo(
    () => canProceedToCase ? offersOn({ ...device, id: modelId, price: 0 }) : null,
    // `device` entsteht bei jeder Darstellung neu; partsKey nennt alles, wovon er abhängt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [partsKey, offersOn, modelId]);
  /** Ohne Ziel gilt der Preis von Hand. */
  const sellingPrice = priceGoal ? offers?.[priceGoal].price ?? 0 : manualPrice;

  const minPrice = Math.round(totalCost * 1.1);
  const maxPrice = Math.round(totalCost * 4.0);

  /** Größe der ersten Serie, wenn der Schnellbau der Kasse wegen sparen musste; gilt, bis jemand selbst umbaut. */
  const [savedFor, setSavedFor] = useState<number | null>(null);

  const handleCaseSelection = (computerCase: any) => {
    setSavedFor(null);
    setSelectedCase(computerCase);
  };

  /** Jeder Steckplatz fasst ein Teil: Ein anderes ersetzt es, ein zweiter Klick nimmt es heraus. */
  const toggleComponent = (component: HardwareComponent) => {
    setSavedFor(null);
    setSelectedComponents(prev => {
      const others = prev.filter(c => c.type !== component.type);
      return prev.some(c => c.id === component.id) ? others : [...others, component];
    });
  };

  // --- Workbench helpers (presentation only, no game logic changes) ---
  const selectedBySlot = selectedComponents.reduce((acc, comp) => {
    acc[comp.type as SlotType] = comp;
    return acc;
  }, {} as Partial<Record<SlotType, HardwareComponent>>);

  const clearSlot = (slot: SlotType) => {
    setSavedFor(null);
    if (slot === 'case') {
      setSelectedCase(null);
      return;
    }
    setSelectedComponents(prev => prev.filter(c => c.type !== slot));
  };

  const applyPreset = (kind: PresetKind) => {
    const built = quickBuild(kind, allComponents, computerCases, { cash, year: currentYear, quarter: currentQuarter, successor: joined !== null });
    setSelectedComponents(built.parts);
    setSavedFor(built.limited ? built.run : null);
    if (!built.case) return;
    setSelectedCase(built.case);
  };

  const startDevelopment = () => {
    if (!modelName.trim() || !selectedCase || sellingPrice === 0) return;

    const newModel: ComputerModel = {
      ...buildModel({
        name: modelName, price: sellingPrice, components: selectedComponents, case: selectedCase,
        year: currentYear, quarter: currentQuarter,
        ...(family && { successor: { family, models } }),
      }),
      id: modelId, priceGoal,
    };

    // Zeige Testbericht vor dem finalen Abschluss
    setCurrentStep('testreport');
    setDevelopedModel(newModel);
  };

  const finalizeModel = () => {
    if (!developedModel) return;

    onModelComplete({ ...developedModel, price: sellingPrice, id: modelId });
  };

                          
  const canProceedToName = canProceedToCase && selectedCase;
  const canProceedToPricing = canProceedToName && modelName.trim();
  const canFinish = canProceedToPricing && sellingPrice > 0 && developmentCost <= cash;

  return (
    <div className="min-h-screen p-4 pb-8 md:p-9">
      <div>
                <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="flex flex-wrap items-center gap-3 mb-6">
            <Button
              onClick={onBack}
              variant="outline"
              className="border bg-card hover:bg-card/40 min-h-[44px]"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              {t('ui:development.sections.backToDashboard')}
            </Button>
            <h1 className="text-2xl md:text-4xl font-bold text-foreground">
              {t('ui:development.sections.computerDevelopment')}
            </h1>
          </div>

          {currentStep === 'build' && families.length > 0 && <FamilyPicker families={families} value={family} onChange={setFamily} />}
          {currentStep === 'build' && (
            <Workbench
              components={allComponents}
              cases={computerCases}
              selected={selectedBySlot}
              selectedCase={selectedCase}
              onPickComponent={toggleComponent}
              onPickCase={handleCaseSelection}
              onClearSlot={clearSlot}
              onApplyPreset={applyPreset}
              savedFor={savedFor}
              modelName={modelName}
              onModelNameChange={setModelName}
              sellingPrice={sellingPrice}
              onPriceChange={price => { setPriceGoal(undefined); setManualPrice(price); }}
              offers={offers}
              priceGoal={priceGoal}
              onGoal={setPriceGoal}
              image={brandImage}
              order={order}
              minPrice={minPrice}
              maxPrice={maxPrice}
              totalCost={totalCost}
              unitCost={unitCost}
              currentQuarter={currentQuarter}
              performance={averagePerf}
              developmentCost={developmentCost}
              cash={cash}
              eraScore={score}
              device={{ ...device, price: sellingPrice }}
              market={market}
              currentYear={currentYear}
              canFinish={canFinish}
              onFinish={startDevelopment}
            />
          )}

          {currentStep === 'testreport' && developedModel && (
            <TestReport
              name={developedModel.name}
              price={developedModel.price}
              review={reviewDevice({ ...device, id: modelId, price: developedModel.price }, market)}
              onContinue={finalizeModel}
              onRevise={() => setCurrentStep('build')}
            />
          )}
        </div>
      </div>
    </div>
  );
};
