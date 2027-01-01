// Testbericht, Werkbank und Empfehlung rechnen mit denselben Zahlen wie der Verkauf.
import { describe, expect, it } from "vitest";
import { EconomyModel } from "@/components/EconomyModel";
import { rivalsOf, toMarketFirms } from "@/lib/game/CompetitorAI";
import { DIFFICULTY_PROFILES } from "@/lib/game/Difficulty";
import { awarenessToReach, MARKET_SEGMENTS, resolveMarket, withoutStockLimits } from "@/lib/game/Market";
import { emptyMarket, marketView } from "@/lib/game/MarketView";
import { createNewGame } from "@/lib/game/NewGame";
import { rateParts, reviewDevice } from "@/lib/game/Review";
import { HardwareManager } from "@/utils/HardwareManager";

const device = (over = {}) => ({
  id: "x", cpu: "Intel 80286", gpu: "EGA Graphics", ram: "256KB RAM", sound: "SID 6581",
  accessories: ['Diskettenlaufwerk 3.5"'], price: 1500, releaseYear: 1986, releaseQuarter: 1, ...over,
});

describe("Testbericht", () => {
  it("gibt genau die Note, mit der die Käufer rechnen, und jeder Punkt ist erklärt", () => {
    for (const [year, quarter] of [[1983, 4], [1986, 1], [1990, 2]]) {
      for (const d of [device(), device({ gpu: undefined }), device({ accessories: [] }), device({ accessories: ["Kassettenlaufwerk"] })]) {
        const review = reviewDevice(d, emptyMarket(year, quarter));
        for (const a of review.audiences) {
          const appeal = EconomyModel.calculateSegmentAppeal(d, a.segment, year, quarter);
          expect(a.score).toBe(Math.round(appeal));
          const sum = a.base + a.parts.reduce((s, p) => s + p.points, 0) - a.deductions.reduce((s, x) => s + x.points, 0);
          expect(Math.max(5, Math.min(100, sum))).toBeCloseTo(appeal);
        }
        expect(review.score).toBe(Math.max(...review.audiences.map(a => a.score)));
        expect(review.score).toBe(rateParts(d, year, quarter).score);
      }
    }
  });

  it("nennt Workstations erst, wenn es dafür Käufer gibt", () => {
    const segments = (year: number) => reviewDevice(device(), emptyMarket(year, 1)).audiences.map(a => a.segment);
    expect(segments(1986)).toEqual(["gamer", "business"]);
    expect(segments(1987)).toEqual(MARKET_SEGMENTS);
  });

  it("erkennt einen besseren eigenen Chip als besser", () => {
    const chip = { id: "c", name: "Pixel GPU", type: "gpu", performance: 100, cost: 200, description: "", exclusive: true, developedYear: 1986, developedQuarter: 1 };
    const before = rateParts(device({ gpu: "VGA Graphics" }), 1987, 1).scores[0].score;
    HardwareManager.setCustomChips([chip] as never);
    try {
      expect(rateParts(device({ gpu: HardwareManager.customChipDisplayName(chip as never) }), 1987, 1).scores[0].score).toBeGreaterThan(before);
    } finally { HardwareManager.setCustomChips([]); }
  });
});

describe("Der heutige Markt", () => {
  it("zeigt mit Konkurrenz weniger Käufer als ohne, und teurer heißt weniger", () => {
    const d = { ...device({ cpu: "Zilog Z80", gpu: "MOS VIC", ram: "16KB RAM", accessories: ["Kassettenlaufwerk"], releaseYear: 1983 }) };
    const market = marketView({ ...createNewGame("normal"), seedSalt: "markt" });
    for (const s of ["gamer", "business"] as const) {
      const at = (price: number) => market.interest({ ...d, price }, s);
      expect(at(600)).toBeGreaterThan(0);
      expect(at(600)).toBeLessThan(emptyMarket(1983, 1).interest({ ...d, price: 600 }, s));
      expect(at(900)).toBeLessThan(at(600));
    }
  });

  it("sagt den Absatz voraus, den der Verkauf ohne Zufall ergibt", () => {
    const d = device({ price: 1200 });
    const game = { ...createNewGame("normal"), year: 1986, quarter: 1 };
    const view = marketView(game);
    const profile = DIFFICULTY_PROFILES.normal;
    const sold = resolveMarket({
      year: 1986, quarter: 1, seed: 1, luck: () => 1, demand: { gamer: 1, business: 1, workstation: 1 },
      firms: [{ id: "player", awareness: awarenessToReach(0), reputation: { gamer: 50, business: 50, workstation: 50 }, devices: [{ id: "x", device: d }] },
        ...withoutStockLimits({ firms: toMarketFirms(rivalsOf(game.competitors, profile, 1986, 1), profile, 1986, 1) }).firms],
    }).units.player.x;
    expect(Math.abs(view.expectedUnits(d, "x") - sold.gamer - sold.business)).toBeLessThanOrEqual(3);
  });
});
