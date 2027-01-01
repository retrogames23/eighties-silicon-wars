import { useTranslation } from "react-i18next";
import { Row, Why } from "@/components/desk/List";
import { Sheet } from "@/components/desk/Sheet";
import { Stepper } from "@/components/desk/Stepper";
import { Button } from "@/components/ui/button";
import { useGame } from "@/hooks/useGame";
import { formatCurrency } from "@/lib/formatters";
import { AREA_TO_ROLE, type BudgetArea } from "@/lib/game/BudgetRules";
import { applicants, budgetSummary, hire, withStaff } from "@/lib/game/Desk";
import { niceStep } from "@/lib/game/steps";

/** Ein Bereich: Budget, Leute und Bewerbungen gehören zusammen, denn das eine wirkt nur mit dem anderen. */
export const AreaSheet = ({ area }: { area: BudgetArea }) => {
  const { t } = useTranslation(["desk", "economy", "ui"]);
  const { game, decide } = useGame();
  const role = AREA_TO_ROLE[area];
  const summary = budgetSummary(game), state = summary.areas[area];
  const crew = game.staff.filter(s => s.role === role);
  const jobs = applicants(game).filter(c => c.role === role).sort((a, b) => b.skill - a.skill);
  const budget = game.budget[area];
  const setBudget = (amount: number) =>
    decide({ key: `budget:${area}`, text: "budget" }, g => ({ ...g, budget: { ...g.budget, [area]: amount } }));
  const skills = (raw: string) =>
    t(`ui:employees.specialties.${raw.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "")}`, { defaultValue: raw });
  const salary = (amount: number) => t("ui:employees.salary", { amount: formatCurrency(amount) });

  return (
    <Sheet title={t(`economy:budget.${area}`)} hint={t(`economy:budget.areaDesc${area[0].toUpperCase()}${area.slice(1)}`)} decides>
      <div className="space-y-1.5">
        <Stepper
          label={t("desk:team.budget")} money value={budget} max={9_999_999} step={Math.max(1000, niceStep(Math.max(budget, state.recommended)))}
          disabled={!state.hasGate && budget === 0} onChange={setBudget}
          advice={state.hasGate ? {
            text: t("desk:recommended", { value: formatCurrency(state.recommended) }), active: state.recommended === budget, onAccept: () => setBudget(state.recommended),
          } : undefined}
        />
        {!state.hasGate ? <p className="text-amber">{t("desk:team.nobody")}</p>
          : budget > Math.max(state.cap, state.recommended) && <p className="text-amber">{t("desk:team.over", { cap: formatCurrency(state.cap) })}</p>}
      </div>

      {crew.length > 0 && (
        <div>
          <h3 className="mb-2 font-semibold">{t("desk:team.crew")}</h3>
          <ul className="divide-y rounded-lg border">
            {crew.map(s => (
              <Row
                key={s.id} title={s.name} detail={<>{t("desk:team.personMorale", { skill: s.skill, morale: s.morale, salary: salary(s.salary_per_quarter) })}<br />{skills(s.specialty)}</>}
                action={<Button
                  variant="outline" className="h-11 md:h-11" aria-label={`${s.name}: ${t("ui:employees.fire")}`}
                  onClick={() => decide({ key: `fire:${s.id}`, text: "fire", params: { name: s.name } }, g => withStaff(g, g.staff.filter(x => x.id !== s.id)))}
                >{t("ui:employees.fire")}</Button>}
              />
            ))}
          </ul>
        </div>
      )}

      <div>
        <h3 className="mb-2 font-semibold">{t("desk:team.jobs")}</h3>
        {jobs.length === 0 ? <p className="text-muted-foreground">{t("desk:team.noJobs")}</p> : (
          <ul className="divide-y rounded-lg border">
            {jobs.map(c => {
              const affordable = game.company.cash >= c.salary_per_quarter;
              return (
                <Row
                  key={c.id} title={c.name} detail={<>{t("desk:team.person", { skill: c.skill, salary: salary(c.salary_per_quarter) })}<br />{skills(c.specialty)}</>}
                  action={<Button
                    className="h-11 md:h-11" disabled={!affordable} aria-label={`${c.name}: ${t("ui:employees.hire")}`}
                    onClick={() => decide({ key: `hire:${c.id}`, text: "hire", params: { name: c.name } }, g => hire(g, c))}
                  >{t(affordable ? "ui:employees.hire" : "ui:employees.tooExpensive")}</Button>}
                />
              );
            })}
          </ul>
        )}
      </div>

      {state.hasGate && (
        <Why>
          <p>{t("desk:team.full", { cap: formatCurrency(state.cap) })}</p>
          <p>{t("desk:team.total", { total: formatCurrency(summary.totalOutflow) })}</p>
        </Why>
      )}
    </Sheet>
  );
};
