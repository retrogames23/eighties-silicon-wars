// Einnahmen und Ausgaben des letzten Quartals, Posten für Posten. Das Spiel merkt sich die
// Summen als Monatswerte, die Posten je Quartal; gezeigt wird überall das Quartal.

import type { GameState } from "@/lib/game/NewGame";

/** Textschlüssel und Betrag. */
type Entry = [key: string, amount: number];

const EXPENSES: [key: string, source: string][] = [
  ["productCosts", "productCosts"], ["marketingBudget", "marketing"], ["developmentCosts", "development"], ["researchBudget", "research"],
  ["supportBudget", "support"], ["salaries", "salaries"], ["portfolioMaintenance", "portfolioMaintenance"], ["fixedOverhead", "fixedOverhead"],
  ...["storage", "capacity", "creditInterest", "partsShortfall", "orderPenalty", "chipPurchase", "warranty", "bureaucracy", "portfolioComplexity", "megaProjects", "overdraftInterest", "loanPayments"]
    .map((k): [string, string] => [k, k]),
];

export function accountOf({ company }: Pick<GameState, "company">) {
  const totalIncome = Math.max(0, Math.round(company.quarterlyRevenue ?? (company.monthlyIncome ?? 0) * 3)) + (company.chipFee ?? 0);
  const totalExpenses = Math.max(0, Math.round((company.monthlyExpenses ?? 0) * 3));
  const { softwareLicenses: software, supportService: service } =
    company.additionalRevenue ?? { softwareLicenses: { games: 0, office: 0 }, supportService: { b2c: 0, b2b: 0 } };
  const extra: Entry[] = [
    ["bigOrders", company.orderIncome ?? 0], ["chipFee", company.chipFee ?? 0], ["gameSoftwareLicenses", software.games], ["officeSoftwareLicenses", software.office], ["b2cSupport", service.b2c], ["b2bSupport", service.b2b],
  ];
  const spent = company.lastQuarterExpenses ?? {};
  const known = EXPENSES.map(([key, source]): Entry => [key, Math.round(spent[source] ?? 0)]);
  const sum = (list: Entry[]) => list.reduce((s, [, amount]) => s + amount, 0);
  const positive = (list: Entry[]) => list.filter(([, amount]) => amount > 0);
  // Was die Summe noch enthält, aber kein Posten nennt, steht als Rest da: Die Rechnung geht immer auf.
  return {
    totalIncome, totalExpenses,
    income: positive([["computerSales", totalIncome - Math.round(sum(extra))], ...extra]),
    expenses: positive([...known, ["otherOperating", totalExpenses - sum(known)]]),
  };
}
