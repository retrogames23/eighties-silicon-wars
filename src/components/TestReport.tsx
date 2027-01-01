import type { ReactNode } from "react";
import { Briefcase, Cpu, Gamepad2, TrendingUp, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { formatCurrency, formatPercent } from "@/lib/formatters";
import { caseAspect, type MarketSegment } from "@/lib/game/Market";
import type { AudienceReview, Review } from "@/lib/game/Review";
import { formatters } from "@/lib/i18n";

interface TestReportProps {
  name: string;
  price: number;
  review: Review;
  onContinue: () => void;
  onRevise: () => void;
}

const ICONS: Record<MarketSegment, LucideIcon> = { gamer: Gamepad2, business: Briefcase, workstation: Cpu };
const scoreColor = (score: number) => score >= 70 ? "text-neon-green" : score >= 50 ? "text-amber" : "text-destructive";

const Row = ({ label, children }: { label: ReactNode; children: ReactNode }) => (
  <div className="flex items-baseline justify-between gap-3">
    <span className="text-muted-foreground">{label}</span>
    <span className="text-right">{children}</span>
  </div>
);

/** Was eine Zielgruppe von dem Gerät hält, und woher ihre Note kommt. */
const Audience = ({ audience: a, price }: { audience: AudienceReview; price: number }) => {
  const { t } = useTranslation(["reviews", "reports", "ui"]);
  const Icon = ICONS[a.segment];
  const parts = [...a.parts].sort((x, y) => y.usual - x.usual);
  return (
    <Card className="border bg-card/80" data-testid={`audience-${a.segment}`}>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between gap-2 text-lg text-foreground">
          <span className="flex items-center gap-2"><Icon className="h-5 w-5" />{t(`reports:segments.${a.segment}`)}</span>
          <span className={scoreColor(a.score)}>{t("reviews:report.ofHundred", { score: a.score })}</span>
        </CardTitle>
        <p className={`font-semibold ${scoreColor(a.score)}`}>{t(`reviews:rating.${a.rating}`)}</p>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <div className="space-y-2">
          {parts.map(p => {
            const name = t(`ui:development.workbench.slots.${p.part === "ram" ? "memory" : p.part}`);
            return (
              <div key={p.part} className="space-y-1">
                <Row label={name}>{t("reviews:report.points", { points: Math.round(p.points), usual: Math.round(p.usual) })}</Row>
                <Progress value={Math.min(100, 100 * p.points / p.usual)} className="h-1.5" aria-label={name} />
              </div>
            );
          })}
          <Row label={t("reviews:report.base")}>{a.base}</Row>
          {a.deductions.map(d => (
            <Row key={d.reason} label={<span className="text-amber">{t(`reviews:deduction.${d.reason}`)}</span>}>
              <span className="text-destructive">−{d.points}</span>
            </Row>
          ))}
        </div>
        <p className={a.caseFit === "worse" ? "text-amber" : "text-muted-foreground"}>{t(`reviews:case.${caseAspect(a.segment)}.${a.caseFit}`)}</p>
        <div className="border-t pt-3">
          <Row label={t("reviews:report.wouldBuy", { price: formatCurrency(price) })}><b>{formatPercent(Math.round(100 * a.interest))}</b></Row>
        </div>
      </CardContent>
    </Card>
  );
};

export const TestReport = ({ name, price, review, onContinue, onRevise }: TestReportProps) => {
  const { t } = useTranslation(["reviews", "reports"]);
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Card className="border bg-card/90">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl font-bold text-foreground sm:text-3xl">{t("reviews:report.title")}</CardTitle>
          <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
            <Badge variant="outline" className="px-4 py-2 text-lg">{name}</Badge>
            <span className={`text-2xl font-bold ${scoreColor(review.score)}`}>{t("reviews:report.ofHundred", { score: review.score })}</span>
          </div>
          <p className="pt-2 text-muted-foreground">{t("reviews:report.explain", { audience: t(`reports:segments.${review.best}`) })}</p>
        </CardHeader>
      </Card>

      <div className={`grid grid-cols-1 gap-6 [&>*]:min-w-0 ${review.audiences.length > 2 ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}>
        {review.audiences.map(a => <Audience key={a.segment} audience={a} price={price} />)}
      </div>
      <p className="text-sm text-muted-foreground">{t("reviews:report.howTo")}</p>

      <Card className="border bg-card/90">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-foreground"><TrendingUp className="h-5 w-5" />{t("reviews:report.market")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Row label={t("reviews:report.expected")}><b>{t("reviews:report.units", { units: formatters.number(review.expectedUnits) })}</b></Row>
          <p className="text-sm text-muted-foreground">{t("reviews:report.expectedHint")}</p>
        </CardContent>
      </Card>

      <Card className="border bg-card/90">
        <CardContent className="space-y-6 pt-6">
          <p className="text-center text-lg font-medium text-neon-cyan">{review.verdict.map(key => t(`reviews:verdict.${key}`, { name })).join(" ")}</p>
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-center sm:gap-4">
            <Button onClick={onRevise} variant="outline" className="h-auto min-h-[48px] whitespace-normal px-6 py-3 text-base">
              <Cpu className="mr-2 h-5 w-5" />{t("reviews:report.revise")}
            </Button>
            <Button onClick={onContinue} className="h-auto min-h-[48px] whitespace-normal px-6 py-3 text-base">
              <TrendingUp className="mr-2 h-5 w-5" />{t("reviews:report.publish")}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
