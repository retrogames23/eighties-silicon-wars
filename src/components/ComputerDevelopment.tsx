import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { 
  ArrowLeft,
} from "lucide-react";
import { TestReport } from "./TestReport";
import { EnhancedTestReportGenerator } from "./EnhancedTestReportGenerator";
import { averagePerformance, buildModel, draftDevelopmentCost, draftSpec, draftUnitCost } from '@/lib/game/ModelFactory';
import { recommendPrice, usualBuyers } from '@/lib/game/Market';
import { EconomyModel } from '@/components/EconomyModel';
import { newId } from '@/lib/game/Playthrough';
import { HardwareManager, type HardwareComponent } from "@/utils/HardwareManager";
import { TestScoringMatrix } from "@/services/TestScoringMatrix";
import { useBackLayer } from '@/hooks/useBackLayer';
import { useTranslation } from 'react-i18next';
import { Workbench } from './development/Workbench';
import type { SlotType } from './development/partTokens';
import type { PresetKind } from './development/QuickBuildPresets';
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
  price: number;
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
  /** Kontostand — die Entwicklung wird beim Start vollständig bezahlt. */
  cash: number;
}

export const ComputerDevelopment = ({ onBack, onModelComplete, currentYear, currentQuarter, customChips, cash, models, owners, startFamily, draft: saved, onDraft }: ComputerDevelopmentProps) => {
  const { t } = useTranslation(['hardware', 'common']);
  const computerCases = getComputerCases(t, currentYear, currentQuarter);
  
  // Ein Nachfolger beginnt neu, außer der Entwurf gehört schon zu ihm.
  const draft = saved?.startFamily === startFamily ? saved : null;
  const [modelName, setModelName] = useState(draft?.name ?? '');
  const [sellingPrice, setSellingPrice] = useState(draft?.price ?? 0);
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
    onDraft({ startFamily, name: modelName, price: sellingPrice, parts: selectedComponents.map(c => c.id), caseId: selectedCase?.id ?? null, family });
  }, [onDraft, startFamily, modelName, sellingPrice, selectedComponents, selectedCase, family]);
  useBackLayer(currentStep === 'testreport', () => setCurrentStep('build'));

  const totalCost = selectedComponents.reduce((sum, comp) => sum + comp.cost, 0) + (selectedCase?.price || 0);
  // Was die Teile beim Verkauf in diesem Quartal kosten.
  const unitCost = draftUnitCost(selectedComponents, selectedCase?.price || 0, currentYear, currentQuarter);
  const averagePerf = averagePerformance(selectedComponents);
  const developmentCost = draftDevelopmentCost(selectedComponents, currentYear, joined !== null);

  // Era-relative preview score (what the test report will likely show)
  const cpuName = selectedComponents.find(c => c.type === 'cpu')?.name || '';
  const gpuName = selectedComponents.find(c => c.type === 'gpu')?.name || '';
  const ramName = selectedComponents.find(c => c.type === 'memory')?.name || '';
  const soundName = selectedComponents.find(c => c.type === 'sound')?.name || 'PC Speaker';
  
  const eraRelativeScore = cpuName && ramName
    ? TestScoringMatrix.getEraRelativeOverallScore(cpuName, gpuName, ramName, soundName, currentYear, currentQuarter,
        selectedComponents.filter(c => c.type === 'storage').map(c => c.name))
    : 0;
    
  // Preisempfehlung auf Basis der Test-Logik (ohne Testlauf)
  // Je Entwurf eine eigene ID — sonst teilen sich zwei Geräte desselben Quartals
  // Verkäufe, Preisempfehlung und Einstellung.
  const [modelId] = useState(() => newId('model'));
  let suggestedPrice = totalCost > 0
    ? recommendPrice(
        { ...draftSpec(selectedComponents), case: selectedCase ?? undefined, releaseYear: currentYear, releaseQuarter: currentQuarter, ...joined },
        EconomyModel.costPerSale(unitCost, currentYear), currentYear, currentQuarter)
    : 0;

  const minPrice = Math.round(totalCost * 1.1);
  const maxPrice = Math.round(totalCost * 4.0);
  suggestedPrice = Math.min(maxPrice, Math.max(minPrice, suggestedPrice));

  // Setze Verkaufspreis automatisch auf empfohlenen Preis wenn noch nicht gesetzt
  if (sellingPrice === 0 && suggestedPrice > 0) {
    setSellingPrice(suggestedPrice);
  }

  const handleCaseSelection = (computerCase: any) => {
    setSelectedCase(computerCase);
  };

  const toggleComponent = (component: HardwareComponent) => {
    const isSelected = selectedComponents.some(c => c.id === component.id);
    const isSameType = selectedComponents.some(c => c.type === component.type);
    
    if (isSelected) {
      setSelectedComponents(prev => prev.filter(c => c.id !== component.id));
    } else if (isSameType && !['sound', 'storage', 'display'].includes(component.type)) {
      // Ersetze Komponente des gleichen Typs (außer optionale)
      setSelectedComponents(prev => [
        ...prev.filter(c => c.type !== component.type),
        component
      ]);
    } else if (!isSameType || ['sound', 'storage', 'display'].includes(component.type)) {
      setSelectedComponents(prev => [...prev, component]);
    }
  };

  // --- Workbench helpers (presentation only, no game logic changes) ---
  const selectedBySlot = selectedComponents.reduce((acc, comp) => {
    acc[comp.type as SlotType] = comp;
    return acc;
  }, {} as Partial<Record<SlotType, HardwareComponent>>);

  const clearSlot = (slot: SlotType) => {
    if (slot === 'case') {
      setSelectedCase(null);
      return;
    }
    setSelectedComponents(prev => prev.filter(c => c.type !== slot));
  };

  const applyPreset = (kind: PresetKind) => {
    const pick = (type: HardwareComponent['type']) => {
      const options = allComponents
        .filter(c => c.type === type && c.available)
        .sort((a, b) => a.performance - b.performance);
      if (options.length === 0) return undefined;
      if (kind === 'budget') return options[0];
      if (kind === 'highend') return options[options.length - 1];
      return options[Math.ceil((options.length - 1) / 2)];
    };

    const picked = (['cpu', 'gpu', 'memory', 'sound', 'storage'] as HardwareComponent['type'][])
      .map(pick)
      .filter((c): c is HardwareComponent => !!c);
    setSelectedComponents(picked);

    const caseOptions = computerCases.filter(c => c.available).sort((a, b) => a.price - b.price);
    if (caseOptions.length === 0) return;
    const caseItem = kind === 'budget'
      ? caseOptions[0]
      : kind === 'highend'
        ? caseOptions[caseOptions.length - 1]
        : caseOptions[Math.floor((caseOptions.length - 1) / 2)];
    setSelectedCase(caseItem);
    setSellingPrice(0);
  };


  const startDevelopment = () => {
    if (!modelName.trim() || !selectedCase || sellingPrice === 0) return;

    const newModel: ComputerModel = {
      ...buildModel({
        name: modelName, price: sellingPrice, components: selectedComponents, case: selectedCase,
        year: currentYear, quarter: currentQuarter,
        ...(family && { successor: { family, models } }),
      }),
      id: modelId,
    };

    // Zeige Testbericht vor dem finalen Abschluss
    setCurrentStep('testreport');
    setDevelopedModel(newModel);
  };

  const finalizeModel = () => {
    if (!developedModel) return;

    onModelComplete({ ...developedModel, price: sellingPrice, id: modelId });
  };

  const canProceedToCase = selectedComponents.some(c => c.type === 'cpu') && 
                                                    selectedComponents.some(c => c.type === 'memory');
                          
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
              modelName={modelName}
              onModelNameChange={setModelName}
              sellingPrice={sellingPrice}
              onPriceChange={setSellingPrice}
              suggestedPrice={suggestedPrice}
              minPrice={minPrice}
              maxPrice={maxPrice}
              totalCost={totalCost}
              unitCost={unitCost}
              currentQuarter={currentQuarter}
              performance={averagePerf}
              developmentCost={developmentCost}
              cash={cash}
              eraScore={eraRelativeScore}
              familySince={joined?.familySince}
              currentYear={currentYear}
              canFinish={canFinish}
              onFinish={startDevelopment}
            />
          )}

          {currentStep === 'testreport' && developedModel && (
            <TestReport
              model={{ ...developedModel, id: modelId }}
              testResult={EnhancedTestReportGenerator.generateTestReport({ ...developedModel, id: modelId }, currentYear, currentQuarter)}
              onContinue={finalizeModel}
              onRevise={() => setCurrentStep('build')}
            />
          )}
        </div>
      </div>
    </div>
  );
};
