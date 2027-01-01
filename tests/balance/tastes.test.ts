import { describe, expect, it } from "bun:test";
import { EconomyModel } from "@/components/EconomyModel";
import { MARKET_SEGMENTS, usualBuyers, type MarketSegment } from "@/lib/game/Market";
import { emptyMarket } from "@/lib/game/MarketView";
import { draftSpec } from "@/lib/game/ModelFactory";
import { HardwareManager, type HardwareComponent } from "@/utils/HardwareManager";

const on = (year: number, quarter: number, type: string) =>
  HardwareManager.getAvailableComponents(year, quarter, []).filter(c => c.available && c.type === type);
const top = (year: number, quarter: number, type: string) => on(year, quarter, type).reduce((a, b) => b.performance > a.performance ? b : a);

/** Was ein Gerät mit diesem Zubehör beim besten Preis einbringt, mit sonst gleicher Technik. */
function profit(segment: MarketSegment, year: number, quarter: number, base: HardwareComponent[], extra: (HardwareComponent | undefined)[]): number {
  const d = { ...draftSpec([...base, ...extra].filter((c): c is HardwareComponent => !!c)), releaseYear: year, releaseQuarter: quarter } as never as Record<string, unknown>;
  const cost = EconomyModel.costPerSale(EconomyModel.calculateBOMCostsWithDecay(d, year, quarter), year);
  const market = emptyMarket(year, quarter);
  return Math.max(...Array.from({ length: 40 }, (_, i) => cost * (1.25 + i * 0.1)).map(price =>
    (price * (1 - EconomyModel.ADMIN_SHARE) - cost) * market.interest({ ...d, price } as never, segment)));
}
const strong = (year: number, quarter: number) => ["cpu", "gpu", "memory"].map(t => top(year, quarter, t));
const part = (name: string, year = 1992) => HardwareManager.getAvailableComponents(year, 4, []).find(c => c.name === name)!;

describe("Was die Zielgruppen mögen", () => {
  it("Büros und Profis ist Sound egal, Spielern nicht", () => {
    const d = { cpu: "Intel 80386", gpu: "VGA Graphics", ram: "1MB RAM", accessories: ["Festplatte 20MB"] };
    const gain = (s: MarketSegment) => EconomyModel.calculateSegmentAppeal({ ...d, sound: "Sound Blaster" }, s, 1988) - EconomyModel.calculateSegmentAppeal({ ...d, sound: "PC Speaker" }, s, 1988);
    expect(gain("business")).toBe(0);
    expect(gain("workstation")).toBe(0);
    expect(gain("gamer")).toBeGreaterThan(5);
  });

  it("ein guter Monitor gefällt allen und lohnt sich bei Profis", () => {
    const d = { cpu: "Intel 80386", gpu: "VGA Graphics", ram: "1MB RAM", sound: "AdLib Sound" };
    for (const s of MARKET_SEGMENTS) {
      expect(EconomyModel.calculateSegmentAppeal({ ...d, accessories: ["Festplatte 20MB", "VGA Monitor"] }, s, 1988))
        .toBeGreaterThan(EconomyModel.calculateSegmentAppeal({ ...d, accessories: ["Festplatte 20MB"] }, s, 1988));
    }
    const base = [...strong(1988, 1), part("Festplatte 20MB")];
    expect(profit("workstation", 1988, 1, base, [part("VGA Monitor")])).toBeGreaterThan(profit("workstation", 1988, 1, base, []));
  });

  it("jede Festplatte lohnt sich im Büro, sobald es sie gibt", () => {
    for (const [name, year, quarter] of [["Festplatte 5MB", 1983, 1], ["Festplatte 10MB", 1983, 2], ["Festplatte 20MB", 1984, 3], ["Festplatte 40MB", 1987, 2]] as const) {
      const floppy = on(year, quarter, "storage").filter(c => c.name.startsWith("Diskette")).reduce((a, b) => b.performance > a.performance ? b : a);
      const base = strong(year, quarter);
      expect(`${name}: ${profit("business", year, quarter, base, [part(name)]) > profit("business", year, quarter, base, [floppy])}`).toBe(`${name}: true`);
    }
  });

  it("CD-ROM: für Spieler besser als eine Diskette, fürs Büro schlechter als eine Festplatte", () => {
    const d = { cpu: "Intel 80386", gpu: "Super VGA", ram: "1MB RAM", sound: "Sound Blaster" };
    const at = (s: MarketSegment, a: string) => EconomyModel.calculateSegmentAppeal({ ...d, accessories: [a] }, s, 1990);
    expect(at("gamer", "CD-ROM Drive")).toBeGreaterThan(at("gamer", 'Diskettenlaufwerk 3.5"'));
    expect(at("business", "CD-ROM Drive")).toBeLessThan(at("business", "Festplatte 20MB"));
  });
});

describe("Büromarkt", () => {
  it("wächst jedes Jahr und bricht nach der Welle der PC-Nachbauten nicht ein", () => {
    for (let year = 1984; year <= 1992; year++) for (const q of [1, 2, 3, 4]) {
      const before = q === 1 ? usualBuyers(year - 1, 4) : usualBuyers(year, q - 1);
      expect(usualBuyers(year, q).business).toBeGreaterThanOrEqual(before.business);
    }
    expect(usualBuyers(1992, 4).business).toBeGreaterThan(usualBuyers(1987, 4).business * 1.2);
  });
});

describe("Grafische Oberflächen ab 1989", () => {
  const gui = (d: object, s: MarketSegment, year: number) =>
    EconomyModel.appealBreakdown({ accessories: ["Festplatte 20MB"], ...d }, s, year).deductions.filter(x => x.reason === "gui").length;
  it("kosten nur Geräte Punkte, auf denen sie nicht laufen, und nur bei Büros und Profis", () => {
    const weak = { cpu: "Intel 80386", gpu: "Commodore VIC-II", ram: "1MB RAM" }, fit = { cpu: "Intel 80386", gpu: "EGA Graphics", ram: "512KB RAM" };
    for (const s of ["business", "workstation"] as const) expect([gui(weak, s, 1988), gui(weak, s, 1989), gui(fit, s, 1989)]).toEqual([0, 1, 0]);
    expect(gui(weak, "gamer", 1989)).toBe(0);
  });
});
