// Preisziele: Jedes Ziel hält, was es verspricht, folgt dem Markt und zieht keine eigene Rechnung auf.

import { describe, expect, it } from "vitest";
import { advanceGame } from "@/lib/game/AdvanceGame";
import { GameMechanics } from "@/lib/game";
import { imageLevel, missingFinesse, nextImage, PRICE_HIKE_TOLERANCE, type MarketDevice } from "@/lib/game/Market";
import { priceGuide, withPrice } from "@/lib/game/ModelFactory";
import { offersFor, PRICE_GOALS, withGoal } from "@/lib/game/PriceGoals";
import { playGame, TECH_LEADER, type Game } from "./bots";

/** Firma mit einem Gerät im Handel, mitten in einer Partie. */
async function selling(year = 1986): Promise<Game> {
  let state: Game;
  await playGame({ name: "halt", play: async (g, turn) => { await TECH_LEADER.play(g, turn); if (g.year === year && g.quarter === 3) state = structuredClone(g); } }, "normal", "ziel");
  return state!;
}
const turn = (g: Game) => GameMechanics.processQuarterTurn(g, undefined, { luck: () => 1 });
const device = (g: Game) => g.models.find((m: any) => m.status === "released");

describe("Preisziele", () => {
  it("Marktanteil ist am günstigsten und verkauft am meisten, Premium am teuersten, Gewinn bringt am meisten", async () => {
    const g = await selling();
    const { share, profit, premium } = offersFor(g, { ...device(g), lastQuarterPrice: undefined });
    expect(share.price).toBeLessThan(profit.price);
    expect(profit.price).toBeLessThan(premium.price);
    expect(share.units).toBeGreaterThan(profit.units);
    expect(profit.units).toBeGreaterThan(premium.units);
    expect(profit.profit).toBeGreaterThanOrEqual(Math.max(share.profit, premium.profit));
    expect(share.price).toBeGreaterThan(priceGuide(device(g), g.year, g.quarter).breakEven);
    // Kein Ziel ist eine Falle: Mehr als ein Sechstel gibt man nicht auf.
    expect(Math.min(share.profit, premium.profit)).toBeGreaterThan(profit.profit * 5 / 6);
  });

  it("der erwartete Absatz stimmt mit dem Verkauf überein", async () => {
    const g = await selling();
    const m = device(g);
    for (const goal of PRICE_GOALS) {
      const followed = withGoal({ ...g, models: [m] }, m.id, goal);
      const { units } = offersFor(followed, followed.models[0])[goal];
      const sold = (await turn({ ...followed } as Game)).quarterResults.modelResults[0];
      // Werbung, Konjunktur und Engpässe der Rivalen kennt die Vorschau nicht.
      expect(sold.recommended + sold.stockBefore).toBeGreaterThan(units * 0.6);
      expect(sold.recommended + sold.stockBefore).toBeLessThan(units * 1.7);
    }
  });

  it("folgt im nächsten Quartal dem Markt, ein Preis von Hand bleibt", async () => {
    const g = await selling();
    const m = device(g);
    const next = async (s: Game) => {
      const r = await turn(s);
      return advanceGame(s, r, { salesAnalysis: undefined, chronicle: undefined, events: [], press: [] } as any);
    };
    const followed = await next(withGoal(g, m.id, "profit"));
    const now = followed.models.find(x => x.id === m.id)!;
    expect(now.price).toBe(offersFor(followed, now).profit.price);
    const byHand = await next({ ...g, models: withPrice(withGoal(g, m.id, "profit").models, m.id, 1234) });
    expect(byHand.models.find(x => x.id === m.id)).toMatchObject({ price: 1234 });
    expect(byHand.models.find(x => x.id === m.id)!.priceGoal).toBeUndefined();
  });

  it("wird nie so viel teurer, dass es Kunden übel nehmen, und lässt eingestellte Geräte in Ruhe", async () => {
    const g = await selling();
    const m = { ...device(g), lastQuarterPrice: 400 };
    for (const goal of PRICE_GOALS) expect(offersFor(g, m)[goal].price).toBeLessThanOrEqual(400 * (1 + PRICE_HIKE_TOLERANCE));
    const old = { ...g, models: [{ ...device(g), status: "discontinued" }] };
    expect(withGoal(old, old.models[0].id, "premium").models).toEqual(old.models);
  });
});

describe("Markenbild", () => {
  const fine: MarketDevice = {
    cpu: "Intel 80386", gpu: "VGA Grafik", ram: "4MB RAM", sound: "AdLib Sound", accessories: [],
    case: { design: 65, quality: 96, price: 240 }, price: 9000, releaseYear: 1989, releaseQuarter: 1,
  };
  const sold = { a: { gamer: 0, business: 1000, workstation: 0 } };

  it("wächst mit edlen Geräten über mehrere Quartale und fällt mit billigen", async () => {
    const g = await selling(1989);
    const noble = { ...device(g), case: fine.case, price: 20_000, releaseYear: 1989, releaseQuarter: 3 };
    const after = (image: number, price: number) => nextImage(image, [{ id: "a", device: { ...noble, price } }], sold, 1989, 3);
    const once = after(0, 20_000);
    expect(once).toBeGreaterThan(0);
    expect(imageLevel(once)).not.toBe("noble");
    let image = 0;
    for (let i = 0; i < 12; i++) image = after(image, 20_000);
    expect(imageLevel(image)).toBe("noble");
    expect(after(image, 300)).toBeLessThan(image);
    // Ohne Verkäufe ändert sich nichts.
    expect(nextImage(0.4, [], {}, 1989, 3)).toBe(0.4);
  });

  it("nennt, was zum edlen Gerät fehlt", async () => {
    const g = await selling(1989);
    const d = { ...device(g), releaseYear: 1989, releaseQuarter: 3 };
    expect(missingFinesse({ ...d, case: { design: 50, quality: 55 } }, 1989, 3)).toContain("case");
    expect(missingFinesse({ ...d, case: fine.case }, 1989, 3)).not.toContain("case");
  });
});
