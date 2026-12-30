// Übersicht aller automatischen Spieler auf der echten Quartalsberechnung.
//   bun scripts/sim/playBots.ts [--verbose]
import { DEGENERATE_BOTS, SENSIBLE_BOTS, playGame } from "../../tests/balance/bots";
import type { DifficultyId } from "@/lib/game/Difficulty";

const usd = (n: number) => `${(n / 1e6).toFixed(1)}M`;
for (const d of ["easy", "normal", "hard"] as DifficultyId[]) {
  console.log(`\n== ${d}`);
  for (const bot of [...DEGENERATE_BOTS, ...SENSIBLE_BOTS]) {
    const r = await playGame(bot, d);
    const f = r.end.finalResults!;
    console.log(
      bot.name.padEnd(44),
      r.bankrupt ? `PLEITE ${r.game.quarter}/${r.game.year}`.padEnd(14) : `Platz ${f.playerRank}`.padEnd(14),
      `Anteil ${f.finalMarketShare.toFixed(1)}%`.padEnd(14),
      `Cash ${usd(r.game.company.cash)}`.padEnd(14), `min ${usd(r.minCash)}`.padEnd(11),
      `Umsatz ${usd(f.totalRevenue)}`.padEnd(16), `Ruf ${Math.round(r.game.company.reputation)}`.padEnd(8), `Chips ${f.customChipsCount}`,
    );
    if (process.argv.includes("--verbose")) {
      console.log("   ", r.quarters.map(q => `${String(q.year).slice(2)}Q${q.quarter}:${q.totalUnitsSold}/${q.marketShare?.toFixed(0)}%/${usd(q.netCashFlow)}`).join(" "));
    }
  }
}
