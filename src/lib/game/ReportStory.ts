// ============================================================================
// ReportStory — was der Quartalsbericht erzählt: Ereignisse, der wichtigste Grund und
// die größte Lücke. Hier wird nur ausgewählt; gerechnet haben Runde und SalesAnalysis.
// ============================================================================

import type { OrderClient, OrderOutcome, OrderResult } from "@/lib/game/BigOrders";
import { raisedFee, type PactOutcome } from "@/lib/game/Pacts";
import type { YearEvent, Chronicle } from "@/lib/game/Chronicle";
import { valueRanking } from "@/lib/game/CompanyValue";
import { MARKET_SEGMENTS, PLAYER_ID } from "@/lib/game/Market";
import type { GameState } from "@/lib/game/NewGame";
import type { SalesAnalysis } from "@/lib/game/SalesAnalysis";
import type { CustomChip, QuarterTurnResult } from "@/lib/game/types";

export type TurnNote =
  | { kind: "emergencyLoan" | "loanCalled"; tone: "bad" }
  | { kind: "overtaken"; tone: "bad"; name: string }
  | { kind: "cashLow"; tone: "bad"; count: number }
  | { kind: "released"; tone: "good"; name: string }
  | { kind: "chip"; tone: "good"; chip: CustomChip }
  | { kind: "order"; tone: "good" | "bad" | "info"; text: "kept" | "keptLoss" | "broken" | "won" | "wonMore" | "lost" | "lostRival" | "goneRival"; client: OrderClient; units: number; amount: number; rival?: string }
  | { kind: "pact"; tone: "good" | "info"; text: "supplier" | "supplierEnd" | "licence" | "licenceLost" | "chip" | "taken"; maker?: string; firm?: string; chip?: string; amount?: number }
  | { kind: "event"; tone: "good" | "info"; event: YearEvent };

/** Ereignisse aus der Chronik, die man sonst erst im Jahresbericht läse. */
const NEWS: YearEvent["kind"][] = ["projectDone", "line", "rivalGone"];

/** Was in der Runde geschah, das Dringende zuerst. */
export function turnNotes(before: GameState, result: QuarterTurnResult, chronicle?: Chronicle): TurnNote[] {
  const after = result.updatedGameState as GameState;
  const notes: TurnNote[] = [];
  if (result.quarterResults.emergencyLoanGranted) notes.push({ kind: "emergencyLoan", tone: "bad" });
  if ((result.quarterResults.loanInfo?.called ?? 0) > 0) notes.push({ kind: "loanCalled", tone: "bad" });

  // Nur melden, wenn es beim jetzigen Tempo wirklich eng wird.
  const flow: number = result.quarterResults.netCashFlow ?? 0, cash = after.company.cash;
  if (flow < 0 && cash > 0 && cash < -flow * 2) notes.push({ kind: "cashLow", tone: "bad", count: Math.max(1, Math.ceil(cash / -flow)) });

  for (const m of after.models) {
    if (m.status === "released" && before.models.find(o => o.id === m.id)?.status === "development") {
      notes.push({ kind: "released", tone: "good", name: m.displayName || m.name });
    }
  }
  const { bigOrder: kept, orderOutcome: asked } = result.quarterResults as { bigOrder: OrderResult | null; orderOutcome: OrderOutcome | null };
  if (kept) {
    const missing = kept.units - kept.delivered;
    notes.push({
      kind: "order", client: kept.client, tone: missing > 0 || kept.profit < 0 ? "bad" : "good", text: missing > 0 ? "broken" : kept.profit < 0 ? "keptLoss" : "kept",
      units: missing > 0 ? missing : kept.units, amount: missing > 0 ? kept.penalty : kept.profit,
    });
  }
  if (asked) {
    const { client, units, price } = asked.terms, rival = result.updatedCompetitors.find(c => c.id === asked.rival)?.name;
    const text = asked.won ? asked.answer === "more" ? "wonMore" : "won" : asked.answer === "more" ? rival ? "lostRival" : "lost" : rival ? "goneRival" : null;
    if (text) notes.push({ kind: "order", client, units, rival, text, amount: units * price, tone: asked.won ? "good" : "info" });
  }
  const { pactOutcome: pact, pactEnded: ended } = result.quarterResults as { pactOutcome: PactOutcome | null; pactEnded: string | null };
  if (ended) notes.push({ kind: "pact", tone: "info", text: "supplierEnd", maker: ended });
  if (pact) {
    const { terms } = pact, nameOf = (id: string) => result.updatedCompetitors.find(c => c.id === id)?.name;
    if (terms.kind === "supplier") { if (pact.agreed) notes.push({ kind: "pact", tone: "good", text: "supplier", maker: terms.maker }); }
    else if (pact.agreed) notes.push({ kind: "pact", tone: "good", text: terms.kind, firm: nameOf(terms.rival), chip: terms.chip.name, amount: terms.kind === "licence" ? pact.answer === "more" ? raisedFee(terms) : terms.fee : 0 });
    else if (pact.taker) notes.push({ kind: "pact", tone: "info", text: "taken", firm: nameOf(pact.taker), chip: terms.chip.name });
    else if (pact.answer === "more") notes.push({ kind: "pact", tone: "info", text: "licenceLost", firm: nameOf(terms.rival), chip: terms.chip.name });
  }
  if (result.newCustomChip) notes.push({ kind: "chip", tone: "good", chip: result.newCustomChip });
  const events = chronicle?.open?.year === before.year ? chronicle.open.events : chronicle?.reports.find(r => r.year === before.year)?.events ?? [];
  for (const event of events) {
    if (event.quarter === before.quarter && NEWS.includes(event.kind)) notes.push({ kind: "event", tone: event.kind === "rivalGone" ? "info" : "good", event });
  }

  // Nur wenn die Führung gerade verloren ging, nicht jedes Quartal erneut.
  const top = valueRanking(after, result.updatedCompetitors)[0];
  if (valueRanking(before, before.competitors)[0].id === PLAYER_ID && top.id !== PLAYER_ID) notes.push({ kind: "overtaken", tone: "bad", name: top.name });
  return [...notes.filter(n => n.tone === "bad"), ...notes.filter(n => n.tone !== "bad")];
}

export type Gap = { kind: "missed" | "unaware" | "elsewhere" | "nothing"; units: number };

/** Woran die meisten Käufe scheiterten, in den Zielgruppen, die überhaupt bei uns kaufen. */
export function biggestGap(analysis: SalesAnalysis): Gap | null {
  const all = MARKET_SEGMENTS.map(s => analysis.segments[s]).filter(s => s.buyers > 0);
  const ours = all.filter(s => s.own + s.missed > 0);
  const sum = (count: (s: (typeof all)[number]) => number) => (ours.length > 0 ? ours : all).reduce((n, s) => n + count(s), 0);
  const missed = sum(s => s.missed);
  // Wer schon kaufen wollte, ist am leichtesten zu gewinnen.
  if (missed > 0 && missed >= analysis.after * 0.1) return { kind: "missed", units: missed };
  const gaps: Gap[] = [
    { kind: "unaware", units: sum(s => s.unaware) },
    { kind: "elsewhere", units: sum(s => s.buyers - s.own - s.unaware - s.nothing) },
    { kind: "nothing", units: sum(s => s.nothing) },
  ];
  const top = gaps.sort((a, b) => b.units - a.units)[0];
  return top.units > 0 ? top : null;
}
