import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Factory, AlertTriangle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { characterOf } from "@/lib/game/CompetitorAI";
import { activeDisruptions, activePriceWars, type PriceWar } from "@/lib/game/LateGame";
import {
  canStartProject, LEVEL_EFFECT, levelOf, MAX_LEVEL, MEGA_PROJECTS, projectOutlook,
  type MegaProjectId, type MegaProjects, type ProjectFirm,
} from "@/lib/game/Projects";

interface ThreatProps {
  year: number;
  quarter: number;
  priceWars: PriceWar[];
  rivalsFightBack: boolean;
}

interface Props {
  year: number;
  quarter: number;
  cash: number;
  researchStaff: number;
  projects: MegaProjects;
  /** Umsatz und Kosten, nach denen sich Preis und Nutzen richten. */
  firm: ProjectFirm;
  /** Zustimmung der Investoren, falls sie die Mehrheit haben. */
  approved: boolean;
  onStart: (id: MegaProjectId) => void;
  onCancel: (id: MegaProjectId) => void;
}

export function MarketThreatsCard({ year, quarter, priceWars, rivalsFightBack }: ThreatProps) {
  const { t } = useTranslation("lategame");
  const items = [
    ...(rivalsFightBack ? activeDisruptions(year, quarter) : []).map(id => t(`threats.disruption.${id}`)),
    ...activePriceWars(priceWars, year, quarter).map(w => t("threats.priceWar", { firm: characterOf(w.firmId)?.name ?? w.firmId })),
  ];
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2"><AlertTriangle className="w-4 h-4" />{t("threats.title")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        {items.length === 0
          ? <span className="text-sm text-muted-foreground">{t("threats.none")}</span>
          : items.map(s => <Badge key={s} variant="destructive" className="whitespace-normal">{s}</Badge>)}
      </CardContent>
    </Card>
  );
}

export function MegaProjectsPanel({ year, quarter, cash, researchStaff, projects, firm, approved, onStart, onCancel }: Props) {
  const { t, i18n } = useTranslation("lategame");
  const money = (n: number) => new Intl.NumberFormat(i18n.language, {
    style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1,
  }).format(n);
  /** Schätzungen auf zwei Stellen, damit sie nicht genauer aussehen, als sie sind. */
  const roughly = (n: number) => money(Number(n.toPrecision(2)));
  const pct = (n: number) => (n * 100).toLocaleString(i18n.language, { maximumFractionDigits: 1 });
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2"><Factory className="w-4 h-4" />{t("title")}</CardTitle>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2">
        {MEGA_PROJECTS.map(def => {
          const st = projects[def.id];
          const level = levelOf(st);
          const building = st?.status === "building";
          const check = canStartProject(def, year, cash, researchStaff, projects, firm.yearRevenue, approved);
          const plan = level < MAX_LEVEL && !building ? projectOutlook(def, projects, firm, year, quarter) : null;
          const step = LEVEL_EFFECT[level] ?? 0;
          return (
            <div key={def.id} data-project={def.id} className="border rounded-md p-3 space-y-2 bg-muted/20 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <div className="font-semibold text-sm">{t(`projects.${def.id}.name`)}</div>
                {level > 0 && <Badge className="whitespace-nowrap">{t("level", { level, max: MAX_LEVEL })}</Badge>}
              </div>
              {step > 0 && (
                <div className="text-xs text-primary">
                  {t(level > 0 ? "nextLevel" : "firstLevel", {
                    effect: t(`projects.${def.id}.effect`, { pull: pct(def.pull * step), parts: pct(def.parts * step), licence: pct(def.licence * step) }),
                  })}
                  {def.id === "distribution" && level === 0 && ` ${t("priceWarHelp")}`}
                </div>
              )}
              {plan && (
                <>
                  <div className="text-xs text-muted-foreground">
                    {t("cost")}: {money(plan.cost)} · {t("buildTime", { q: def.buildQuarters })} · {t("upkeep", { amount: money(plan.upkeep) })}
                  </div>
                  {year >= def.minYear && (
                    <div className={`text-xs ${plan.gain > 0 ? "text-emerald-400" : "text-yellow-300"}`}>
                      {plan.gain > 0
                        ? t("worthIt", { yearly: roughly(plan.yearly), gain: roughly(plan.gain) })
                        : t("notWorthIt", { loss: roughly(-plan.gain) })}
                    </div>
                  )}
                </>
              )}
              {building && (
                <div className="space-y-1">
                  <Progress value={(st.quartersDone / def.buildQuarters) * 100} />
                  <div className="text-xs">
                    {t("building", { done: st.quartersDone, total: def.buildQuarters, rate: money((st.cost ?? def.cost) / def.buildQuarters) })}
                  </div>
                  {st.quartersDone === 0 && (
                    <Button size="sm" variant="outline" className="w-full" onClick={() => onCancel(def.id)}>{t("cancel")}</Button>
                  )}
                </div>
              )}
              {level >= MAX_LEVEL && <div className="text-xs text-muted-foreground">{t("complete")}</div>}
              {plan && (
                <Button size="sm" className="w-full" disabled={!check.ok} onClick={() => onStart(def.id)}>
                  {check.ok ? t(level > 0 ? "expand" : "start")
                    : check.reason === "year" ? t("locked.year", { year: def.minYear })
                    : check.reason === "staff" ? t("locked.staff", { n: def.minResearchStaff })
                    : check.reason === "investors" ? t("locked.investors")
                    : t("locked.cash")}
                </Button>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
