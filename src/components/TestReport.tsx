import { formatPercent } from "@/lib/formatters";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { useTranslation } from "react-i18next";
import type { RatedPart, Rating } from "@/services/TestScoringMatrix";
import { 
  Gamepad2, 
  Briefcase, 
  Cpu, 
  Star, 
  TrendingUp, 
  Award,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Zap
} from "lucide-react";

/** Alle Texte sind Schlüssel; übersetzt wird erst bei der Anzeige. */
export interface TestResult {
  overallScore: number;
  categories: {
    gaming: { score: number; rating: Rating | "notApplicable"; comments: string[]; priceValue: number };
    business: { score: number; rating: Rating | "notApplicable"; comments: string[]; priceValue: number };
    workstation: { score: number; rating: Rating | "notApplicable"; comments: string[]; priceValue: number };
  };
  compatibility: {
    score: number;
    rating: Rating;
    bottlenecks: string[];
    synergies: string[];
  };
  buildQuality: {
    score: number;
    rating: Rating;
    components: RatedPart[];
    caseMatch: boolean;
  };
  marketImpact: {
    reputationChange: number;
    expectedSalesBoost: number;
    competitorResponse: string;
    marketPosition: string;
  };
  finalVerdict: string[];
}

interface TestReportProps {
  model: any;
  testResult: TestResult;
  onContinue: () => void;
  onRevise: () => void;
}

export const TestReport = ({ model, testResult, onContinue, onRevise }: TestReportProps) => {
  const { t } = useTranslation();
  const getRatingColor = (rating: Rating | "notApplicable") => {
    switch (rating) {
      case 'excellent': case 'outstanding': return 'text-neon-green';
      case 'veryGood': case 'good': return 'text-neon-green';
      case 'satisfactory': return 'text-amber';
      case 'sufficient': case 'weak': return 'text-orange-400';
      case 'poor': return 'text-destructive';
      default: return 'text-muted-foreground';
    }
  };

  const getScoreIcon = (score: number) => {
    if (score >= 90) return <Award className="w-4 h-4 text-amber" />;
    if (score >= 80) return <CheckCircle className="w-4 h-4 text-neon-green" />;
    if (score >= 70) return <Star className="w-4 h-4 text-neon-cyan" />;
    if (score >= 60) return <Zap className="w-4 h-4 text-amber" />;
    return <XCircle className="w-4 h-4 text-destructive" />;
  };

  return (
    <div className="min-h-screen p-4 sm:p-6">
      <div>
                <div className="max-w-6xl mx-auto space-y-6">
          {/* Header */}
          <Card className="border bg-card/90">
            <CardHeader className="text-center">
              <CardTitle className="text-2xl sm:text-3xl font-bold text-foreground">
                {t('reviews:testReport.magazinTitle')}
              </CardTitle>
              <p className="text-neon-cyan">{t('reviews:testReport.subtitle')}</p>
              <div className="flex flex-wrap items-center justify-center gap-4 mt-4">
                <Badge variant="outline" className="text-lg px-4 py-2">
                  {model.name}
                </Badge>
                <div className="flex items-center gap-2">
                  {getScoreIcon(testResult.overallScore)}
                  <span className="text-2xl font-bold text-neon-green">
                    {testResult.overallScore}/100
                  </span>
                </div>
              </div>
            </CardHeader>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 [&>*]:min-w-0">
            {/* Zielgruppen-Bewertungen */}
            <div className="space-y-6">
              {/* Gaming */}
              <Card className="border bg-card/80">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-foreground">
                    <Gamepad2 className="w-5 h-5" />
                    {t('reviews:testReport.gamingTitle')}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex justify-between items-center">
                    <span className="text-lg font-semibold">{t('reviews:testReport.rating')}:</span>
                    <span className={`text-lg font-bold ${getRatingColor(testResult.categories.gaming.rating)}`}>
                      {t(`reviews:rating.${testResult.categories.gaming.rating}`)}
                    </span>
                  </div>
                  
                  <div className="flex justify-between items-center">
                    <span>{t('reviews:testReport.performance')}:</span>
                    <div className="flex items-center gap-2">
                      {getScoreIcon(testResult.categories.gaming.score)}
                      <span>{testResult.categories.gaming.score}/100</span>
                    </div>
                  </div>
                  
                  <div className="flex justify-between items-center">
                    <span>{t('reviews:testReport.priceValue')}:</span>
                    <span className={` ${testResult.categories.gaming.priceValue >= 80 ? 'text-neon-green' : 
                      testResult.categories.gaming.priceValue >= 60 ? 'text-amber' : 'text-destructive'}`}>
                      {Math.round(testResult.categories.gaming.priceValue)}/100
                    </span>
                  </div>
                  
                  <Progress value={testResult.categories.gaming.score} className="h-2" />
                  
                  <div className="text-sm space-y-1">
                    {testResult.categories.gaming.comments.map((comment, idx) => (
                      <p key={idx} className="text-muted-foreground">• {t(comment)}</p>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/* Business */}
              <Card className="border bg-card/80">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-foreground">
                    <Briefcase className="w-5 h-5" />
                    {t('reviews:testReport.businessTitle')}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex justify-between items-center">
                    <span className="text-lg font-semibold">{t('reviews:testReport.rating')}:</span>
                    <span className={`text-lg font-bold ${getRatingColor(testResult.categories.business.rating)}`}>
                      {t(`reviews:rating.${testResult.categories.business.rating}`)}
                    </span>
                  </div>
                  
                  <div className="flex justify-between items-center">
                    <span>{t('reviews:testReport.performance')}:</span>
                    <div className="flex items-center gap-2">
                      {getScoreIcon(testResult.categories.business.score)}
                      <span>{testResult.categories.business.score}/100</span>
                    </div>
                  </div>
                  
                  <div className="flex justify-between items-center">
                    <span>{t('reviews:testReport.priceValue')}:</span>
                    <span className={` ${testResult.categories.business.priceValue >= 80 ? 'text-neon-green' : 
                      testResult.categories.business.priceValue >= 60 ? 'text-amber' : 'text-destructive'}`}>
                      {Math.round(testResult.categories.business.priceValue)}/100
                    </span>
                  </div>
                  
                  <Progress value={testResult.categories.business.score} className="h-2" />
                  
                  <div className="text-sm space-y-1">
                    {testResult.categories.business.comments.map((comment, idx) => (
                      <p key={idx} className="text-muted-foreground">• {t(comment)}</p>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/* Workstation */}
              <Card className="border bg-card/80">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-foreground">
                    <Cpu className="w-5 h-5" />
                    {t('reviews:testReport.workstationTitle')}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex justify-between items-center">
                    <span className="text-lg font-semibold">{t('reviews:testReport.rating')}:</span>
                    <span className={`text-lg font-bold ${getRatingColor(testResult.categories.workstation.rating)}`}>
                      {t(`reviews:rating.${testResult.categories.workstation.rating}`)}
                    </span>
                  </div>
                  
                  <div className="flex justify-between items-center">
                    <span>{t('reviews:testReport.performance')}:</span>
                    <div className="flex items-center gap-2">
                      {getScoreIcon(testResult.categories.workstation.score)}
                      <span>{testResult.categories.workstation.score}/100</span>
                    </div>
                  </div>
                  
                  <div className="flex justify-between items-center">
                    <span>{t('reviews:testReport.priceValue')}:</span>
                    <span className={` ${testResult.categories.workstation.priceValue >= 80 ? 'text-neon-green' : 
                      testResult.categories.workstation.priceValue >= 60 ? 'text-amber' : 'text-destructive'}`}>
                      {Math.round(testResult.categories.workstation.priceValue)}/100
                    </span>
                  </div>
                  
                  <Progress value={testResult.categories.workstation.score} className="h-2" />
                  
                  <div className="text-sm space-y-1">
                    {testResult.categories.workstation.comments.map((comment, idx) => (
                      <p key={idx} className="text-muted-foreground">• {t(comment)}</p>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Technische Analyse */}
            <div className="space-y-6">
              {/* Komponentenharmonie */}
              <Card className="border bg-card/80">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-foreground">
                    <Zap className="w-5 h-5" />
                    {t('reviews:testReport.harmony')}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex justify-between items-center">
                    <span className="text-lg font-semibold">{t('reviews:testReport.harmonyShort')}:</span>
                    <span className={`text-lg font-bold ${getRatingColor(testResult.compatibility.rating)}`}>
                      {t(`reviews:rating.${testResult.compatibility.rating}`)}
                    </span>
                  </div>
                  
                  <div className="flex justify-between items-center">
                    <span>{t('reviews:testReport.tuning')}:</span>
                    <div className="flex items-center gap-2">
                      {getScoreIcon(testResult.compatibility.score)}
                      <span>{testResult.compatibility.score}/100</span>
                    </div>
                  </div>
                  
                  <Progress value={testResult.compatibility.score} className="h-2" />
                  
                  {testResult.compatibility.synergies.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="font-semibold text-neon-green flex items-center gap-1">
                        <CheckCircle className="w-4 h-4" />
                        {t('reviews:testReport.synergies')}
                      </h4>
                      {testResult.compatibility.synergies.map((synergy, idx) => (
                        <p key={idx} className="text-sm text-neon-green">• {t(synergy)}</p>
                      ))}
                    </div>
                  )}
                  
                  {testResult.compatibility.bottlenecks.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="font-semibold text-destructive flex items-center gap-1">
                        <AlertTriangle className="w-4 h-4" />
                        {t('reviews:testReport.bottlenecks')}
                      </h4>
                      {testResult.compatibility.bottlenecks.map((bottleneck, idx) => (
                        <p key={idx} className="text-sm text-destructive">• {t(bottleneck)}</p>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Verarbeitungsqualität */}
              <Card className="border bg-card/80">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-foreground">
                    <Award className="w-5 h-5" />
                    {t('reviews:testReport.buildQuality')}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex justify-between items-center">
                    <span className="text-lg font-semibold">{t('reviews:testReport.quality')}:</span>
                    <span className={`text-lg font-bold ${getRatingColor(testResult.buildQuality.rating)}`}>
                      {t(`reviews:rating.${testResult.buildQuality.rating}`)}
                    </span>
                  </div>
                  
                  <div className="flex justify-between items-center">
                    <span>{t('reviews:testReport.overallScore')}:</span>
                    <div className="flex items-center gap-2">
                      {getScoreIcon(testResult.buildQuality.score)}
                      <span>{testResult.buildQuality.score}/100</span>
                    </div>
                  </div>
                  
                  <Progress value={testResult.buildQuality.score} className="h-2" />
                  
                  <div className="space-y-2">
                    <h4 className="font-semibold text-foreground">{t('reviews:testReport.componentDetails')}</h4>
                    {testResult.buildQuality.components.map((component, idx) => (
                      <p key={idx} className="text-sm text-muted-foreground">• {t(`reviews:parts.${component.part}`, { rating: t(`reviews:rating.${component.rating}`) })}</p>
                    ))}
                    
                    {testResult.buildQuality.caseMatch ? (
                      <p className="text-sm text-neon-green">{t('reviews:testReport.caseFits')}</p>
                    ) : (
                      <p className="text-sm text-amber">{t('reviews:testReport.caseMismatch')}</p>
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Marktauswirkungen */}
              <Card className="border bg-card/80">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-foreground">
                    <TrendingUp className="w-5 h-5" />
                    {t('reviews:testReport.marketImpact')}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="text-center">
                      <p className="text-sm text-muted-foreground">{t('reviews:testReport.reputation')}</p>
                      <p className={`font-bold text-lg ${testResult.marketImpact.reputationChange >= 0 ? 'text-neon-green' : 'text-destructive'}`}>
                        {testResult.marketImpact.reputationChange >= 0 ? '+' : ''}{testResult.marketImpact.reputationChange}
                      </p>
                    </div>
                    
                    <div className="text-center">
                      <p className="text-sm text-muted-foreground">{t('reviews:testReport.salesBoost')}</p>
                      <p className={`font-bold text-lg ${testResult.marketImpact.expectedSalesBoost >= 0 ? 'text-neon-green' : 'text-destructive'}`}>
                        {testResult.marketImpact.expectedSalesBoost >= 0 ? '+' : ''}{formatPercent(testResult.marketImpact.expectedSalesBoost)}
                      </p>
                    </div>
                  </div>
                  
                  <div className="space-y-2">
                    <p className="text-sm">
                      <span className="text-muted-foreground">{t('reviews:testReport.marketPosition')}</span>
                      <span className="text-neon-green font-semibold">{t(testResult.marketImpact.marketPosition)}</span>
                    </p>
                    
                    <p className="text-sm">
                      <span className="text-muted-foreground">{t('reviews:testReport.competitorResponse')}</span>
                      <span className="text-neon-cyan">{t(testResult.marketImpact.competitorResponse)}</span>
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>

          {/* Fazit */}
          <Card className="border bg-card/90">
            <CardHeader>
              <CardTitle className="text-2xl font-bold text-foreground text-center">
                {t('reviews:testReport.verdictTitle')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-lg text-center text-neon-cyan bg-card p-4 sm:p-6 rounded-lg font-medium">
                {testResult.finalVerdict.map(key => t(key, { name: model.name })).join(" ")}
              </p>
              
              <div className="flex flex-col-reverse gap-3 mt-6 sm:flex-row sm:justify-center sm:gap-4">
                <Button
                  onClick={onRevise}
                  variant="outline"
                  className="h-auto min-h-[48px] whitespace-normal text-base sm:text-lg px-6 py-3"
                >
                  <Cpu className="w-5 h-5 mr-2" />
                  {t('reviews:testReport.actionRevise')}
                </Button>
                <Button
                  onClick={onContinue}
                  className="h-auto min-h-[48px] whitespace-normal text-base sm:text-lg px-6 py-3"
                >
                  <TrendingUp className="w-5 h-5 mr-2" />
                  {t('reviews:testReport.actionPublish')}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};