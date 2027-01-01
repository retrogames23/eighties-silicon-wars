import { useTranslation } from "react-i18next";
import { Facts, Part, Why } from "@/components/desk/List";
import { Ranking } from "@/components/desk/Ranking";
import { Sheet } from "@/components/desk/Sheet";
import { ForecastDetails } from "@/components/ForecastCard";
import { HeadquartersCanvas } from "@/components/headquarters/LivingOffice";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useReportText, YearReportView } from "@/components/YearReportView";
import { useGame } from "@/hooks/useGame";
import { formatCompactCurrency, formatCurrency, formatPercent } from "@/lib/formatters";
import { accountOf } from "@/lib/game/Account";
import { goalLead, yearGoal } from "@/lib/game/Chronicle";
import { playerValue, PROFIT_MULTIPLE } from "@/lib/game/CompanyValue";
import { headquartersOf, STAGES } from "@/lib/game/Headquarters";
import {
  cancelProject, canStartProject, LEVEL_EFFECT, levelOf, MAX_LEVEL, MEGA_PROJECTS, playerProjectFirm, projectOutlook, startProject, type MegaProjectDef,
} from "@/lib/game/Projects";
import { investorsApprove } from "@/lib/game/Shareholders";
import { formatters } from "@/lib/i18n";
import { StaffService } from "@/services/StaffService";

export const ForecastSheet = () => {
  const { t } = useTranslation("reports");
  const { forecast } = useGame();
  return forecast && (
    <Sheet title={t("forecast.title", { quarter: formatters.quarter(forecast.quarter, forecast.year) })}>
      <ForecastDetails forecast={forecast} />
      <Why><p>{t("forecast.hint")}</p></Why>
    </Sheet>
  );
};

export const ValueSheet = () => {
  const { t } = useTranslation(["desk", "ui", "reports"]);
  const { game } = useGame();
  const { goal: goalText } = useReportText();
  const value = playerValue(game), goal = yearGoal(game), lead = goal ? goalLead(game, goal) : 0;
  return (
    <Sheet title={t("ui:value.title")} hint={t("ui:value.goal")}>
      {goal && (
        <p data-goal>
          <b>{t("reports:year.goalTitle", { year: goal.year })}:</b> {goalText(goal)}{" "}
          <span className="text-muted-foreground">{t(lead >= 0 ? "reports:year.ahead" : "reports:year.behind", { amount: formatCompactCurrency(Math.abs(lead)) })}</span>
        </p>
      )}
      <Part title={t("desk:firm.ranking")}><Ranking /></Part>
      <Part title={t("desk:firm.calculation")}>
        <Facts
          rows={[
            [t("ui:value.cash"), formatCompactCurrency(value.cash)],
            [t("ui:value.debt"), formatCompactCurrency(-value.debt)],
            value.stock > 0 && [t("ui:value.stock"), formatCompactCurrency(value.stock)],
            [t("ui:value.profit", { multiple: PROFIT_MULTIPLE, profit: formatCompactCurrency(value.yearProfit) }), formatCompactCurrency(value.profitValue)],
            [t("ui:value.ownShare"), `× ${formatPercent(Math.round(value.ownShare * 100))}`],
          ]}
          total={[t("ui:value.total"), formatCompactCurrency(value.total)]}
        />
      </Part>
    </Sheet>
  );
};

/** Das letzte Quartal, Posten für Posten. */
export const AccountSheet = () => {
  const { t } = useTranslation(["desk", "ui"]);
  const { income, expenses, totalIncome, totalExpenses } = accountOf(useGame().game);
  return (
    <Sheet title={t("desk:firm.lastQuarter")}>
      <h3 className="font-semibold">{t("ui:account.sections.income")}</h3>
      <Facts rows={income.map(([key, amount]) => [t(`ui:account.income.${key}`), formatCurrency(amount)])} total={[t("ui:account.labels.total"), formatCurrency(totalIncome)]} />
      <Part title={t("ui:account.sections.expenses")}>
        <Facts rows={expenses.map(([key, amount]) => [t(`ui:account.expenses.${key}`), formatCurrency(-amount)])} total={[t("ui:account.labels.total"), formatCurrency(-totalExpenses)]} />
      </Part>
      <div className="border-t pt-4"><Facts rows={[]} total={[t("desk:firm.profit"), formatCurrency(totalIncome - totalExpenses)]} /></div>
    </Sheet>
  );
};

export const ProjectsSheet = () => {
  const { t } = useTranslation("lategame");
  return (
    <Sheet title={t("title")} decides>
      {MEGA_PROJECTS.map(def => <Project key={def.id} def={def} />)}
      <Why><p>{t("subtitle")}</p></Why>
    </Sheet>
  );
};

const Project = ({ def }: { def: MegaProjectDef }) => {
  const { t, i18n } = useTranslation(["lategame", "desk", "financing"]);
  const { game, decide } = useGame();
  const { year, quarter } = game;
  const projects = game.megaProjects ?? {}, firm = playerProjectFirm(game);
  const state = projects[def.id], level = levelOf(state), step = LEVEL_EFFECT[level] ?? 0;
  const building = state?.status === "building";
  const check = canStartProject(def, year, game.company.cash, StaffService.aggregate(game.staff).byRole.researcher, projects, firm.yearRevenue, investorsApprove(game.vcRounds));
  const plan = level < MAX_LEVEL && !building ? projectOutlook(def, projects, firm, year, quarter) : null;
  const name = t(`lategame:projects.${def.id}.name`);
  const percent = (n: number) => (n * step * 100).toLocaleString(i18n.language, { maximumFractionDigits: 1 });
  /** Schätzungen auf zwei Stellen, damit sie nicht genauer aussehen, als sie sind. */
  const roughly = (n: number) => formatCompactCurrency(Number(n.toPrecision(2)));

  return (
    <section data-project={def.id} className="space-y-2 border-b pb-4">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-semibold">{name}</h3>
        {level > 0 && <span className="whitespace-nowrap text-xs text-muted-foreground">{t("lategame:level", { level, max: MAX_LEVEL })}</span>}
      </div>
      {step > 0 && (
        <p>
          {t(level > 0 ? "lategame:nextLevel" : "lategame:firstLevel", { effect: t(`lategame:projects.${def.id}.effect`, { pull: percent(def.pull), parts: percent(def.parts), licence: percent(def.licence) }) })}
          {def.id === "distribution" && level === 0 && ` ${t("lategame:priceWarHelp")}`}
        </p>
      )}
      {plan && (
        <>
          <p className="text-muted-foreground">
            {t("lategame:cost")}: {formatCompactCurrency(plan.cost)} · {t("lategame:buildTime", { q: def.buildQuarters })} · {t("lategame:upkeep", { amount: formatCompactCurrency(plan.upkeep) })}
          </p>
          {year >= def.minYear && (
            <p className={plan.gain > 0 ? "text-primary" : "text-amber"}>
              {plan.gain > 0 ? t("lategame:worthIt", { yearly: roughly(plan.yearly), gain: roughly(plan.gain) }) : t("lategame:notWorthIt", { loss: roughly(-plan.gain) })}
            </p>
          )}
          <Button
            variant={check.ok && plan.gain > 0 ? "default" : "outline"} className="h-12 md:h-11 w-full" disabled={!check.ok}
            onClick={() => decide({ key: `project:${def.id}`, text: "project" }, g => ({ ...g, megaProjects: startProject(g.megaProjects, def.id, playerProjectFirm(g).yearRevenue) }))}
          >
            {check.ok ? t(level > 0 ? "lategame:expand" : "lategame:start")
              : check.reason === "year" ? t("lategame:locked.year", { year: def.minYear })
              : check.reason === "staff" ? t("lategame:locked.staff", { n: def.minResearchStaff })
              : t(check.reason === "investors" ? "lategame:locked.investors" : "lategame:locked.cash")}
          </Button>
        </>
      )}
      {building && (
        <>
          <Progress value={state.quartersDone / def.buildQuarters * 100} className="h-2" />
          <p>{t("lategame:building", { done: state.quartersDone, total: def.buildQuarters, rate: formatCompactCurrency((state.cost ?? def.cost) / def.buildQuarters) })}</p>
          {state.quartersDone === 0 && (
            <Button
              variant="outline" className="h-12 md:h-11 w-full"
              onClick={() => decide({ key: `project:${def.id}`, text: "cancelProject" }, g => ({ ...g, megaProjects: cancelProject(g.megaProjects, def.id) }))}
            >{t("lategame:cancel")}</Button>
          )}
        </>
      )}
      {level >= MAX_LEVEL && <p className="text-muted-foreground">{t("lategame:complete")}</p>}
    </section>
  );
};

/** Alle abgeschlossenen Geschäftsjahre, das neueste zuerst. */
export const ReportsSheet = () => {
  const { t, money } = useReportText();
  const reports = useGame().game.chronicle?.reports ?? [];
  return (
    <Sheet title={t("year.archive")}>
      {reports.length === 0 && <p className="text-muted-foreground">{t("year.archiveEmpty")}</p>}
      {reports.map((r, i) => (
        <details key={r.year} className="rounded-lg border px-3">
          <summary className="flex min-h-[44px] cursor-pointer flex-wrap items-center gap-x-2 py-2">
            <b>{r.year}</b><span className="text-muted-foreground">{t("year.summary", { rank: r.rank, value: money(r.value), profit: money(r.profit) })}</span>
          </summary>
          <div className="space-y-3 pb-3">
            <YearReportView report={r} previous={reports[i - 1]} />
            {r.investors.map(g => (
              <p key={g.investor} className={g.met ? "text-primary" : "text-destructive"}>{t(g.met ? "ui:meeting.met" : "ui:meeting.missed", { name: t(`financing:cast.${g.investor}.name`) })}</p>
            ))}
          </div>
        </details>
      )).reverse()}
    </Sheet>
  );
};

export const HeadquartersSheet = () => {
  const { t } = useTranslation(["ui", "desk"]);
  const { game } = useGame();
  const { stage, workforce, team } = headquartersOf(game);
  const next = STAGES[STAGES.findIndex(([name]) => name === stage) + 1];
  return (
    <Sheet title={t("desk:firm.headquarters")} hint={t(`headquarters.stage.${stage}`)}>
      <HeadquartersCanvas game={game} />
      <p>{workforce > team + 1
        ? t("headquarters.people", { count: workforce, people: formatters.number(workforce), team: team + 1 })
        : t("headquarters.teamOnly", { count: workforce })}</p>
      {next && <p className="text-muted-foreground">{t(`headquarters.next.${next[0]}`, { people: formatters.number(next[1]) })}</p>}
      <Why title={t("headquarters.why")}><p>{t("headquarters.description")}</p></Why>
    </Sheet>
  );
};
