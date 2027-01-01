// Produktfamilien: Stammkunden, Altlasten und billigere Nachfolger — für alle Firmen gleich.

import { describe, it, expect } from "vitest";
import { GameMechanics } from "@/lib/game";
import { quarterIndex } from "@/lib/game/Difficulty";
import {
  adviseFamily, advanceOwners, familyDrag, familyOf, familyOutlook, joinFamily, loyaltyOf, SUCCESSOR_COST, type Owners,
} from "@/lib/game/Family";
import { PLAYER_ID, previewSales, resolveMarket, usualBuyers, type MarketDevice, type MarketFirm } from "@/lib/game/Market";
import { explainSales } from "@/lib/game/SalesAnalysis";
import { draftDevelopmentCost } from "@/lib/game/ModelFactory";
import { available, design, FAMILY_CHOICES, newGame, playGame, SENSIBLE_BOTS, withFamilies, type Game } from "./bots";

const device = (over: Partial<MarketDevice> = {}): MarketDevice =>
  ({ cpu: "MOS 6502", gpu: "MOS VIC", ram: "16KB RAM", sound: "PC Speaker", price: 400, releaseYear: 1983, releaseQuarter: 1, ...over });
const firm = (id: string, d: MarketDevice, over: Partial<MarketFirm> = {}): MarketFirm =>
  ({ id, awareness: 0.6, reputation: { gamer: 50, business: 50, workstation: 50 }, devices: [{ id: "d", device: d }], ...over });
const market = (firms: MarketFirm[]) => ({ year: 1984, quarter: 1, firms, demand: { gamer: 1, business: 1, workstation: 1 }, seed: 1 });
const sold = (firms: MarketFirm[], id: string) => Object.values(resolveMarket(market(firms)).units[id].d).reduce((s, n) => s + n, 0);
const loyal = (share: number) => ({ gamer: share, business: share, workstation: share });

const age = (years: number) => familyDrag({ familySince: 0, releaseYear: 1983 + years, releaseQuarter: 1 });
const parts = (g: Game) => (["cpu", "gpu", "memory", "sound", "storage"] as const).map(t => available(g, t)[0]);

describe("Produktfamilien", () => {
  it("Stammkunden kaufen eher die eigene Familie, ein Gerät einer anderen Familie haben sie nichts davon", () => {
    const rival = firm("r", device());
    const plain = sold([firm("a", device({ family: "x" })), rival], "a");
    expect(sold([firm("a", device({ family: "x" }), { loyalty: { x: loyal(0.1) } }), rival], "a")).toBeGreaterThan(plain * 1.2);
    expect(sold([firm("a", device({ family: "neu" }), { loyalty: { x: loyal(0.1) } }), rival], "a")).toBe(plain);
    // Was die Firma gewinnt, fehlt zum Teil dem Rivalen.
    expect(sold([firm("a", device({ family: "x" }), { loyalty: { x: loyal(0.3) } }), rival], "r")).toBeLessThan(sold([firm("a", device()), rival], "r"));
  });

  it("ohne Familienangabe ist jedes Gerät seine eigene Familie", () => {
    expect(familyOf({ id: "d" })).toBe("d");
    const rival = firm("r", device());
    expect(sold([firm("a", device(), { loyalty: { d: loyal(0.1) } }), rival], "a"))
      .toBe(sold([firm("a", device({ family: "d" }), { loyalty: { d: loyal(0.1) } }), rival], "a"));
  });

  it("die schnelle Vorschau kennt Stammkunden und Altlasten auch", () => {
    const own = firm("a", device({ family: "x", familySince: -20 }), { loyalty: { x: loyal(0.2) } });
    const input = market([own, firm("r", device())]);
    const units = resolveMarket({ ...input, luck: () => 1 }).units.a.d;
    expect(Math.abs(previewSales(input, "a")(own.devices).d - units.gamer - units.business - units.workstation)).toBeLessThan(4);
  });

  it("Altlasten beginnen erst nach einiger Zeit und wachsen immer schneller", () => {
    expect(age(0)).toBe(0);
    expect(age(1)).toBe(0);
    expect(age(3)).toBeGreaterThan(0);
    expect(age(6) - age(5)).toBeGreaterThan(age(4) - age(3));
    expect(familyDrag({ releaseYear: 1992, releaseQuarter: 4 })).toBe(0);
  });

  it("Besitzer kommen mit jedem Verkauf dazu und werden ohne Nachfolger weniger", () => {
    let owners: Owners = advanceOwners(undefined, [{ family: "x", units: { gamer: 1200, business: 0, workstation: 0 } }]);
    expect(owners.x.gamer).toBe(1200);
    owners = advanceOwners(owners, []);
    expect(owners.x.gamer).toBe(1100);
    for (let i = 0; i < 100; i++) owners = advanceOwners(owners, []);
    expect(owners).toEqual({});
  });

  it("der Anteil der Stammkunden ist begrenzt, und ohne Käufer gibt es keine", () => {
    const l = loyaltyOf({ x: { gamer: 1e9, business: 0, workstation: 1000 } }, { ...usualBuyers(1984, 1) });
    expect(l.x.gamer).toBeLessThan(0.5);
    expect(l.x.business).toBe(0);
    expect(l.x.workstation).toBe(0);
  });

  it("ein Nachfolger ist billiger, zählt als nächste Generation und erbt das Alter der Familie", () => {
    const g = newGame("easy");
    expect(design(g, parts(g), 600)).toBe(true);
    const first = g.models[0];
    // Solange das erste Gerät nicht erschienen ist, gibt es nichts fortzusetzen.
    expect(joinFamily(g.models, familyOf(first))).toBeNull();
    g.models = [{ ...first, status: "released" }];
    expect(design(g, parts(g), 600, first.id)).toBe(true);
    const next = g.models[1];
    expect(next).toMatchObject({ family: first.id, revision: 2, familySince: quarterIndex(1983, 1) });
    expect(next.developmentCost).toBe(Math.round(first.developmentCost * SUCCESSOR_COST / 1000) * 1000);
    expect(next.developmentCost).toBe(draftDevelopmentCost(parts(g), 1983, true));
    expect(joinFamily(g.models, "gibt es nicht")).toBeNull();
  });

  it("der Rat des Spiels: erst fortsetzen, bei zu alten Familien neu anfangen", () => {
    const models = [{ id: "x", name: "Eins", status: "released", releaseYear: 1983, releaseQuarter: 1 }];
    const owners = { x: { gamer: 20_000, business: 5000, workstation: 0 } };
    const at = (year: number) => familyOutlook(models, owners, usualBuyers(year, 1), year, 1);
    expect(adviseFamily(at(1985))).toBe("x");
    expect(adviseFamily(at(1992))).toBeNull();
    expect(at(1985)[0]).toMatchObject({ name: "Eins", generation: 1, owners: 25_000 });
    expect(adviseFamily([])).toBeNull();
  });

  it("die Auswertung nennt Stammkunden als eigene Ursache, und die Summe stimmt", () => {
    const at = (loyalty: number) => market([firm(PLAYER_ID, device({ family: "x" }), { loyalty: { x: loyal(loyalty) } }), firm("ibm", device())]);
    const [a, b] = [at(0.05), at(0.15)];
    const changes = explainSales(a, b);
    expect(changes.map(c => c.cause)).toEqual(["family"]);
    expect(changes[0].units).toBe(sold(b.firms, PLAYER_ID) - sold(a.firms, PLAYER_ID));
  });

  it("in der echten Partie sammeln alle Firmen Stammkunden, und Rivalen fangen irgendwann neu an", async () => {
    const { game } = await playGame(SENSIBLE_BOTS[1], "normal", "familie");
    expect(Object.keys(game.owners).length).toBeGreaterThan(0);
    for (const c of game.competitors.filter((c: any) => c.status !== "bankrupt")) {
      const families = Object.keys(c.owners);
      expect(families.length).toBeGreaterThan(1);
      expect(families.length).toBeLessThan(5);
    }
  });

  it("ein Spielstand von früher läuft ohne Familien weiter", async () => {
    let g = newGame("normal");
    for (let t = 0; t < 8; t++) {
      await SENSIBLE_BOTS[1].play(g, t);
      const { updatedGameState } = await GameMechanics.processQuarterTurn(g);
      g = { ...updatedGameState, quarter: g.quarter % 4 + 1, year: g.year + (g.quarter === 4 ? 1 : 0) };
    }
    const strip = ({ family: _f, familySince: _s, ...m }: any) => m;
    const old = { ...g, owners: undefined, models: g.models.map(strip), competitors: g.competitors.map(({ owners: _o, ...c }: any) => ({ ...c, models: c.models.map(strip) })) };
    const { updatedGameState, quarterResults } = await GameMechanics.processQuarterTurn(old);
    expect(quarterResults.totalUnitsSold).toBeGreaterThan(0);
    expect(Object.keys(updatedGameState.owners).length).toBeGreaterThan(0);
    expect(FAMILY_CHOICES.advice(updatedGameState)).not.toBeNull();
  });

  for (const other of ["same", "fresh"] as const) {
    it(`planen lohnt sich mehr als ${other === "same" ? "immer dieselbe Familie" : "jedes Mal ein Neuanfang"}`, async () => {
      const worth = async (f: keyof typeof FAMILY_CHOICES) => {
        let sum = 0;
        for (let i = 0; i < 6; i++) sum += (await playGame(withFamilies(f), "normal", `s${i}`)).end.finalResults!.companyValue;
        return sum;
      };
      expect(await worth("advice")).toBeGreaterThan(await worth(other) * 1.03);
    }, 20_000);
  }
});
