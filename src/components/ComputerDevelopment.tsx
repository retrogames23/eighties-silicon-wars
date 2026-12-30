import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { 
  ArrowLeft,
  Cpu,
  HardDrive,
  MemoryStick,
  Volume2,
  Monitor,
  Disc,
  Zap,
  Package,
  Gamepad2,
  Briefcase,
  ChevronRight,
  ChevronLeft,
  DollarSign,
  Lock
} from "lucide-react";
import { TestReport } from "./TestReport";
import { EnhancedTestReportGenerator } from "./EnhancedTestReportGenerator";
import { GameMechanics } from "@/lib/game";
import { averagePerformance, buildModel, draftDevelopmentCost, draftSpec, draftUnitCost } from '@/lib/game/ModelFactory';
import { recommendPrice, usualBuyers } from '@/lib/game/Market';
import { EconomyModel } from '@/components/EconomyModel';
import { newId } from '@/lib/game/Playthrough';
import { HardwareManager, type HardwareComponent } from "@/utils/HardwareManager";
import { PriceRecommendationManager } from "@/services/PriceRecommendationManager";
import { TestScoringMatrix } from "@/services/TestScoringMatrix";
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

interface ComputerDevelopmentProps {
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

export const ComputerDevelopment = ({ onBack, onModelComplete, currentYear, currentQuarter, customChips, cash, models, owners, startFamily }: ComputerDevelopmentProps) => {
  const { t } = useTranslation(['hardware', 'common']);
  const computerCases = getComputerCases(t, currentYear, currentQuarter);
  
  const [modelName, setModelName] = useState('');
  const [sellingPrice, setSellingPrice] = useState(0);
  const [currentStep, setCurrentStep] = useState<'build' | 'testreport'>('build');
  const [developedModel, setDevelopedModel] = useState<ComputerModel | null>(null);


  // Lade verfügbare Komponenten über zentralen HardwareManager
  const allComponents = HardwareManager.getAvailableComponents(currentYear, currentQuarter, customChips);

  const families = familyOutlook(models, owners, usualBuyers(currentYear, currentQuarter), currentYear, currentQuarter);
  const [family, setFamily] = useState<string | null>(() => startFamily ?? adviseFamily(families));
  const joined = family ? joinFamily(models, family) : null;

  // Ein Nachfolger beginnt mit den Teilen seines Vorgängers.
  const predecessor = startFamily ? models.filter(m => familyOf(m) === startFamily).at(-1) : undefined;
  const [selectedComponents, setSelectedComponents] = useState<HardwareComponent[]>(() => {
    if (!predecessor) return [];
    const names = [predecessor.cpu, predecessor.gpu, predecessor.ram, predecessor.sound, ...(predecessor.accessories ?? [])];
    return allComponents.filter(c => c.available && names.includes(c.name));
  });
  const [selectedCase, setSelectedCase] = useState<any>(() => computerCases.find(c => c.available && c.id === predecessor?.case?.id) ?? null);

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
  const existingRecommendation = PriceRecommendationManager.getPriceRecommendation(modelId);
  
  let suggestedPrice: number;
  if (existingRecommendation && !existingRecommendation.adopted) {
    suggestedPrice = existingRecommendation.recommendedPrice;
  } else {
    suggestedPrice = totalCost > 0
      ? recommendPrice(
          { ...draftSpec(selectedComponents), releaseYear: currentYear, releaseQuarter: currentQuarter, ...joined },
          EconomyModel.costPerSale(unitCost, currentYear), currentYear, currentQuarter)
      : 0;
  }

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

    // Prüfe ob Preisempfehlung adoptiert werden soll
    const recommendation = PriceRecommendationManager.getPriceRecommendation(modelId);
    let finalPrice = sellingPrice;
    
    if (recommendation && !recommendation.adopted && sellingPrice === recommendation.recommendedPrice) {
      // User hat Empfehlung übernommen - markiere als adoptiert
      PriceRecommendationManager.adoptPriceRecommendation(modelId);
      finalPrice = recommendation.recommendedPrice;
    }

    const finalModel = {
      ...developedModel,
      price: finalPrice,
      id: modelId
    };

    onModelComplete(finalModel);
  };

  const canProceedToCase = selectedComponents.some(c => c.type === 'cpu') && 
                                                    selectedComponents.some(c => c.type === 'memory');
                          
  const canProceedToName = canProceedToCase && selectedCase;
  const canProceedToPricing = canProceedToName && modelName.trim();
  const canFinish = canProceedToPricing && sellingPrice > 0 && developmentCost <= cash;

  const getComponentIcon = (type: HardwareComponent['type']) => {
    switch (type) {
      case 'cpu': return Cpu;
      case 'gpu': return Monitor;
      case 'memory': return MemoryStick;
      case 'sound': return Volume2;
      case 'storage': return HardDrive;
      case 'display': return Monitor;
      default: return Zap;
    }
  };

  const getTypeColor = (type: HardwareComponent['type']) => {
    switch (type) {
      case 'cpu': return 'bg-red-500/20 text-red-300 border-red-500/30';
      case 'gpu': return 'bg-blue-500/20 text-blue-300 border-blue-500/30';
      case 'memory': return 'bg-green-500/20 text-green-300 border-green-500/30';
      case 'sound': return 'bg-purple-500/20 text-purple-300 border-purple-500/30';
      case 'storage': return 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30';
      case 'display': return 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30';
      default: return 'bg-gray-500/20 text-gray-300 border-gray-500/30';
    }
  };

  return (
    <div className="min-h-screen bg-gradient-crt p-4 md:p-6">
      <div className="crt-screen">
        <div className="scanline" />

        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="flex flex-wrap items-center gap-3 mb-6">
            <Button
              onClick={onBack}
              variant="outline"
              className="retro-border bg-card/20 hover:bg-card/40 min-h-[44px]"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              {t('ui:development.sections.backToDashboard')}
            </Button>
            <h1 className="text-2xl md:text-4xl font-bold neon-text text-neon-green">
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
