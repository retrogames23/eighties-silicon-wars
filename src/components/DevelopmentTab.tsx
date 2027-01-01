import { formatCurrency, formatPercent } from "@/lib/formatters";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Cpu, Monitor, Zap, TrendingUp, Plus } from "lucide-react";
import type { ComputerModel } from '@/types/ComputerModel';
import { ModelStatusGuard } from '@/services/ModelStatusGuard';
import { ConfirmButton } from '@/components/ConfirmButton';
import { clearanceValue } from '@/lib/game/Production';
import { PriceEditor } from '@/components/PriceEditor';
import { CapacityPanel } from '@/components/CapacityPanel';
import type { GameState } from '@/lib/game/NewGame';
import { SupplyPanel } from '@/components/SupplyPanel';
import { FamilyPanel } from '@/components/FamilyPanel';
import { ProductionEditor } from '@/components/ProductionEditor';
import type { Forecast } from '@/lib/game/Forecast';
import { useTranslation } from 'react-i18next';
import { formatters } from '@/lib/i18n';

interface DevelopmentTabProps {
  gameState: GameState;
  onOperations: (update: (g: GameState) => GameState) => void;
  models: ComputerModel[];
  /** Mit Familie: Nachfolger entwickeln. */
  onDevelopNewModel: (family?: string) => void;
  onDiscontinueModel?: (modelId: string) => void;
  onPriceChange: (modelId: string, price: number) => void;
  forecast: Forecast | null;
  onProductionChange: (modelId: string, quantity: number | null) => void;
  onClearStock: (modelId: string) => void;
  year: number;
  quarter: number;
}

export const DevelopmentTab = ({ gameState, onOperations, models, onDevelopNewModel, onDiscontinueModel, onPriceChange, forecast, onProductionChange, onClearStock, year, quarter }: DevelopmentTabProps) => {
  const { t } = useTranslation(['ui', 'common']);
  
  // Use ModelStatusGuard to exclude development models from statistics
  const totalRevenue = ModelStatusGuard.calculateTotalRevenue(models);
  const totalUnitsSold = ModelStatusGuard.calculateTotalUnitsSold(models);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'development': return 'text-amber-400';
      case 'released': return 'text-neon-green';
      case 'discontinued': return 'text-red-400';
      default: return 'text-muted-foreground';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'development': return t('ui:development.status.development');
      case 'released': return t('ui:development.status.released');  
      case 'discontinued': return t('ui:development.status.discontinued');
      default: return status;
    }
  };

  return (
    <div className="space-y-6">
      {/* Übersichtskarten */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="retro-border bg-card/50 backdrop-blur-sm p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">{t('ui:development.labels.totalRevenue')}</p>
              <p className="text-2xl font-bold text-neon-green neon-text font-mono">
                {formatCurrency(totalRevenue)}
              </p>
            </div>
            <TrendingUp className="w-6 h-6 text-neon-green" />
          </div>
        </Card>

        <Card className="retro-border bg-card/50 backdrop-blur-sm p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">{t('ui:development.labels.models')}</p>
              <p className="text-2xl font-bold text-neon-green neon-text font-mono">
                {models.length}
              </p>
            </div>
            <Monitor className="w-6 h-6 text-neon-green" />
          </div>
        </Card>

        <Card className="retro-border bg-card/50 backdrop-blur-sm p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">{t('ui:development.labels.unitsSold')}</p>
              <p className="text-2xl font-bold text-neon-cyan neon-text font-mono">
                {formatters.number(totalUnitsSold)}
              </p>
            </div>
            <Zap className="w-6 h-6 text-neon-cyan" />
          </div>
        </Card>

        <Card className="retro-border bg-card/50 backdrop-blur-sm p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">{t('ui:development.labels.inDevelopment')}</p>
                <p className="text-2xl font-bold text-amber-400 neon-text font-mono">
                  {ModelStatusGuard.getDevelopmentModels(models).length}
                </p>
              </div>
              <Cpu className="w-6 h-6 text-amber-400" />
            </div>
        </Card>
      </div>

      {/* Neues Modell entwickeln Button */}
      <Card className="retro-border bg-card/50 backdrop-blur-sm p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h3 className="text-lg sm:text-xl font-bold text-primary neon-text break-words">{t('ui:development.sections.newModelDevelopment')}</h3>
            <p className="text-muted-foreground mt-1 text-sm sm:text-base">
              {t('ui:development.descriptions.newModelDevelopment')}
            </p>
          </div>
          <Button 
            onClick={() => onDevelopNewModel()}
            className="retro-button bg-neon-green text-black hover:bg-neon-green/80 font-bold w-full sm:w-auto shrink-0"
            size="lg"
          >
            <Plus className="w-5 h-5 mr-2" />
            {t('ui:development.actions.startDevelopment')}
          </Button>
        </div>
      </Card>

      <FamilyPanel models={models} owners={gameState.owners} year={year} quarter={quarter} onDevelop={onDevelopNewModel} />
      {forecast && models.length > 0 && <CapacityPanel gameState={gameState} plan={forecast.capacity} onChange={onOperations} />}
      {forecast && models.length > 0 && <SupplyPanel plan={forecast.supply} onChange={onOperations} />}

      {/* Modell-Liste */}
      <div className="space-y-4">
        <h3 className="text-xl font-bold text-primary neon-text">{t('ui:development.sections.currentModels')}</h3>
        
        {models.length === 0 ? (
          <Card className="retro-border bg-card/50 backdrop-blur-sm p-8 text-center">
            <Monitor className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground">{t('ui:development.descriptions.noModels')}</p>
            <p className="text-sm text-muted-foreground mt-2">
              {t('ui:development.descriptions.noModelsHint')}
            </p>
          </Card>
        ) : (
          models.map((model) => (
            <Card key={model.id} className="retro-border bg-card/50 backdrop-blur-sm p-4 sm:p-6">
              <div className="mb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-2">
                    <h4 className="text-lg font-bold text-primary">{model.displayName || model.name}</h4>
                    {model.revision > 1 && (
                      <Badge variant="outline" className="text-xs">
                        {t('ui:family.generation', { number: model.revision })}
                      </Badge>
                    )}
                    <Badge variant="outline" className={getStatusColor(model.status)}>
                      {getStatusText(model.status)}
                    </Badge>
                  </div>
                  
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm mb-4">
                    <div>
                      <span className="text-muted-foreground">{t('ui:development.components.cpu')}</span>
                      <span className="block break-words text-primary font-medium">{model.cpu}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">{t('ui:development.components.memory')}</span>
                      <span className="block break-words text-primary font-medium">{model.ram}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">{t('ui:development.labels.price')}</span>
                      <span className="block break-words text-neon-cyan font-mono font-bold">
                        {formatCurrency(model.price)}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">{t('ui:development.labels.sales')}</span>
                      <span className="block break-words text-neon-green font-mono font-bold">
                        {formatters.number(model.unitsSold)}
                      </span>
                    </div>
                  </div>

                  {model.status !== 'discontinued' && (
                    <PriceEditor model={model} year={year} quarter={quarter} costFactor={forecast?.supply.costFactor} onChange={price => onPriceChange(model.id, price)} />
                  )}
                  {(() => {
                    const plan = forecast?.models.find(m => m.id === model.id);
                    return plan && model.status !== 'discontinued' && (
                      <ProductionEditor
                        model={model}
                        plan={plan}
                        limitedBy={forecast!.production.limitedBy}
                        onChange={quantity => onProductionChange(model.id, quantity)}
                        onClearStock={() => onClearStock(model.id)}
                      />
                    );
                  })()}

                  {model.status === 'development' && model.developmentProgress !== undefined && (
                    <div className="mb-4">
                      <div className="flex justify-between items-center mb-2">
                        <span className="text-sm text-muted-foreground">{t('ui:development.labels.developmentProgress')}</span>
                        <span className="text-sm font-mono text-amber-400">
                          {formatPercent(model.developmentProgress)}
                        </span>
                      </div>
                      <Progress 
                        value={model.developmentProgress} 
                        className="h-2"
                      />
                    </div>
                  )}
                </div>

                {model.status === 'released' && onDiscontinueModel && (
                  <ConfirmButton
                    variant="outline" destructive
                    className="min-h-[44px] w-full border-red-400/50 text-red-400 hover:bg-red-400/10 sm:w-auto"
                    question={t('ui:development.discontinue.question', { name: model.displayName || model.name })}
                    consequence={t(model.stock ? 'ui:development.discontinue.consequenceStock' : 'ui:development.discontinue.consequence', {
                      units: formatters.number(model.stock ?? 0), amount: formatCurrency(clearanceValue([model])),
                    })}
                    action={t('ui:development.actions.discontinue')}
                    onConfirm={() => onDiscontinueModel(model.id)}
                  >
                    {t('ui:development.actions.discontinue')}
                  </ConfirmButton>
                )}
              </div>

              {/* Zusätzliche Details für Released/Discontinued Modelle */}
              {model.status !== 'development' && (() => {
                const lifetimeRevenue = model.lifetimeRevenue ?? model.unitsSold * model.price;
                const lifetimeProfit = model.lifetimeProfit ?? lifetimeRevenue - model.developmentCost;
                const roi = model.developmentCost > 0 ? (lifetimeProfit / model.developmentCost) * 100 : null;

                return (
                <div className="border-t border-border pt-4 mt-4">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                    <div>
                      <span className="text-muted-foreground">{t('ui:development.labels.developmentCost')}</span>
                      <span className="block break-words font-mono text-red-400">
                        {formatCurrency(model.developmentCost)}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">{t('ui:development.labels.revenue')}</span>
                      <span className="block break-words font-mono text-neon-cyan">
                        {formatCurrency(lifetimeRevenue)}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">{t('ui:development.labels.release')}</span>
                      <span className="block break-words font-medium">
                        Q{model.releaseQuarter}/{model.releaseYear}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">ROI</span>
                      <span className={`block font-mono font-bold ${
                        (roi ?? 0) >= 0 ? 'text-neon-green' : 'text-red-400'
                      }`}>
                        {roi !== null ? formatPercent(roi) : 'N/A'}
                      </span>
                    </div>
                  </div>
                </div>
                );
              })()}
            </Card>
          ))
        )}
      </div>
    </div>
  );
};