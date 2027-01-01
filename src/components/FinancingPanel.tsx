// Financing panel: bank loan & VC pitch in one tab. Fully i18n via "financing" namespace.
import { formatCurrency, formatPercent } from "@/lib/formatters";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Landmark, TrendingUp, AlertCircle } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import {
  calculateLoanOffer,
  calcQuarterlyAnnuity,
  type Loan,
} from "@/types/financing";
import { LoanService } from "@/services/LoanService";
import type { GameState } from "@/lib/game/NewGame";
import { equityGivenAway } from "@/lib/game/Shareholders";
import { formatters } from "@/lib/i18n";
import { InvestorsCard } from "@/components/InvestorsCard";
import { PitchCard } from "@/components/PitchCard";

interface FinancingPanelProps {
  gameState: GameState;
  onLoanTaken: (loan: Loan) => void;
  onChange: (update: (g: GameState) => GameState) => void;
}

/** 0,085 → „8,5“. Das Prozentzeichen steht im Text. */
const rate = (annual: number) => formatters.number(Math.round(annual * 1000) / 10);

export function FinancingPanel({ gameState, onLoanTaken, onChange }: FinancingPanelProps) {
  const { t } = useTranslation('financing');
  const loans = LoanService.active(gameState.loans);
  // Alte Spielstände kennen nur das letzte Quartal.
  const lastRevenue = gameState.company?.quarterlyRevenue ?? 0;
  const recentRevenues: number[] = gameState.revenueHistory ?? (lastRevenue > 0 ? [lastRevenue] : []);
  const outstandingDebt = LoanService.outstandingDebt(gameState.loans);
  const sold = equityGivenAway(gameState.vcRounds);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="retro-border">
          <CardContent className="pt-6">
            <div className="text-xs text-muted-foreground">{t('stats.outstandingDebt')}</div>
            <div className="text-2xl font-bold">{formatCurrency(outstandingDebt)}</div>
          </CardContent>
        </Card>
        <Card className="retro-border">
          <CardContent className="pt-6">
            <div className="text-xs text-muted-foreground">{t('stats.equityGiven')}</div>
            <div className="text-2xl font-bold">{formatPercent(sold)}</div>
          </CardContent>
        </Card>
        <Card className="retro-border">
          <CardContent className="pt-6">
            <div className="text-xs text-muted-foreground">{t('stats.founderRemaining')}</div>
            <div className="text-2xl font-bold">{formatPercent(100 - sold)}</div>
          </CardContent>
        </Card>
      </div>

      <InvestorsCard gameState={gameState} onChange={onChange} />

      <Tabs defaultValue="loan" className="w-full">
        <TabsList className="retro-border bg-card/50">
          <TabsTrigger value="loan" className="retro-tab">
            <Landmark className="h-4 w-4 mr-2" />{t('tabs.loan')}
          </TabsTrigger>
          <TabsTrigger value="vc" className="retro-tab">
            <TrendingUp className="h-4 w-4 mr-2" />{t('tabs.vc')}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="loan" className="space-y-4">
          <BankLoanCard
            year={gameState.year}
            quarter={gameState.quarter}
            reputation={gameState.company.reputation}
            recentRevenues={recentRevenues}
            outstandingDebt={outstandingDebt}
            activeLoans={loans}
            onLoanTaken={onLoanTaken}
          />
        </TabsContent>

        <TabsContent value="vc" className="space-y-4">
          <PitchCard gameState={gameState} onChange={onChange} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ----------------------------- Bank Loan -----------------------------

function BankLoanCard({
  year, quarter, reputation, recentRevenues, outstandingDebt, activeLoans, onLoanTaken,
}: {
  year: number; quarter: number; reputation: number;
  recentRevenues: number[]; outstandingDebt: number; activeLoans: Loan[];
  onLoanTaken: (loan: Loan) => void;
}) {
  const { t } = useTranslation('financing');
  const offer = calculateLoanOffer(reputation, year, recentRevenues, outstandingDebt);
  const [amount, setAmount] = useState(0);
  const [term, setTerm] = useState(12);

  useEffect(() => {
    setAmount(Math.min(offer.maxPrincipal, Math.round(offer.maxPrincipal * 0.5)));
  }, [offer.maxPrincipal]);

  const quarterlyPayment = amount > 0 ? calcQuarterlyAnnuity(amount, offer.annualRate, term) : 0;
  const totalPayback = quarterlyPayment * term;
  const totalInterest = totalPayback - amount;

  const apply = () => {
    if (amount <= 0) return;
    onLoanTaken(LoanService.create({
      principal: amount, annualRate: offer.annualRate, quartersTotal: term, year, quarter,
    }));
    toast({
      title: t('loan.toast.takenTitle'),
      description: t('loan.toast.takenDesc', {
        amount: formatCurrency(amount),
        rate: rate(offer.annualRate),
      }),
    });
  };

  return (
    <div className="space-y-4">
      <Card className="retro-border">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Landmark className="h-5 w-5" />{t('loan.title', { quarter, year })}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div>{t('loan.rateLabel', { reputation: Math.round(reputation) })}</div>
            <div className="font-semibold">{t('loan.ratePa', { rate: rate(offer.annualRate) })}</div>
            <div>{t('loan.avgQuarterlyRevenue')}</div>
            <div className="font-semibold">{formatCurrency(offer.avgQuarterlyRevenue)}</div>
            <div>{t('loan.maxPrincipal')}</div>
            <div className="font-semibold">{formatCurrency(offer.maxPrincipal)}</div>
          </div>
          {!offer.eligible && (
            <div className="flex items-start gap-2 p-3 bg-destructive/10 rounded text-destructive text-xs">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{t('loan.notEligible', { reason: offer.reasons.map(r => t(`loan.refusals.${r}`)).join(' · ') || t('loan.reasonFallback') })}</span>
            </div>
          )}

          {offer.eligible && (
            <>
              <Separator className="my-2" />
              <div className="space-y-3">
                <div>
                  <Label id="loan-amount" className="text-sm">{t('loan.amount', { amount: formatCurrency(amount) })}</Label>
                  <Slider
                    aria-labelledby="loan-amount" valueText={formatCurrency(amount)}
                    min={50_000} max={offer.maxPrincipal} step={10_000}
                    value={[amount]} onValueChange={(v) => setAmount(v[0])}
                  />
                </div>
                <div>
                  <Label className="text-xs">{t('loan.term')}</Label>
                  <div className="flex gap-2 mt-1">
                    {offer.quartersOptions.map(q => (
                      <Button
                        key={q} size="sm"
                        variant={term === q ? "default" : "outline"}
                        onClick={() => setTerm(q)}
                      >{t('loan.termOption', { q })}</Button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs p-3 bg-muted/30 rounded">
                  <div>{t('loan.quarterlyPayment')}</div>
                  <div className="font-mono">{formatCurrency(quarterlyPayment)}</div>
                  <div>{t('loan.totalPayback')}</div>
                  <div className="font-mono">{formatCurrency(totalPayback)}</div>
                  <div>{t('loan.totalInterest')}</div>
                  <div className="font-mono">{formatCurrency(totalInterest)}</div>
                </div>
                <ConfirmButton
                  disabled={amount < 50_000} className="min-h-[44px] w-full"
                  question={t('loan.question', { amount: formatCurrency(amount) })}
                  consequence={t('loan.consequence', {
                    count: term, payment: formatCurrency(quarterlyPayment), interest: formatCurrency(totalInterest),
                  })}
                  action={t('loan.take')}
                  onConfirm={apply}
                >{t('loan.take')}</ConfirmButton>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {activeLoans.length > 0 && (
        <Card className="retro-border">
          <CardHeader>
            <CardTitle className="text-base">{t('loan.active.title')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {activeLoans.map(l => (
              <div key={l.id} className="flex justify-between items-center p-2 bg-muted/20 rounded">
                <div>
                  <div className="font-semibold">
                    {t('loan.active.summary', {
                      principal: formatCurrency(Number(l.principal)),
                      rate: rate(Number(l.annual_interest_rate)),
                    })}
                  </div>
                  <div className="text-muted-foreground">
                    {t('loan.active.progress', {
                      paid: l.quarters_paid,
                      total: l.quarters_total,
                      outstanding: formatCurrency(Number(l.outstanding_balance)),
                    })}
                  </div>
                </div>
                <div className="text-right">
                  <div>{t('loan.active.rate', { amount: formatCurrency(Number(l.quarterly_payment)) })}</div>
                  {l.consecutive_defaults > 0 && (
                    <Badge variant="destructive" className="text-xs">
                      {t('loan.active.defaults', { count: l.consecutive_defaults })}
                    </Badge>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
