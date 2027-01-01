import { describe, expect, it } from "bun:test";
import { PARTS, partPrice, type PartType } from "@/data/hardwareParts";
import { HardwareManager } from "@/utils/HardwareManager";
import { draftUnitCost } from "@/lib/game/ModelFactory";

const at = (year: number, quarter: number) => year * 4 + quarter;
const all = (Object.entries(PARTS) as [PartType, (typeof PARTS)[PartType]][]).flatMap(([type, list]) => list.map(p => ({ ...p, type })));
const find = (name: string) => all.find(p => p.name === name)!;
/** Quartal der Vorstellung; Belege in docs/hardware-quellen.md. */
const INTRODUCED: Record<string, [number, number]> = {
  "Motorola 68000": [1979, 3], "Intel 80286": [1982, 1], "Intel 80386": [1985, 4], "Intel 80486": [1989, 2],
  "EGA Graphics": [1984, 3], "VGA Graphics": [1987, 2], "Super VGA": [1987, 1],
  "Yamaha YM2149": [1985, 1], "AdLib Sound": [1987, 2], "Sound Blaster": [1989, 4], "Sound Blaster Pro": [1991, 2],
  "EGA Monitor": [1984, 3], "Multisync Monitor": [1985, 4], "VGA Monitor": [1987, 2],
};

describe("Bauteile", () => {
  it("kein Teil ist zu kaufen, bevor es vorgestellt wurde", () => {
    for (const [name, [y, q]] of Object.entries(INTRODUCED)) {
      const p = find(name);
      expect(`${name} ${at(p.year, p.quarter) >= at(y, q)}`).toBe(`${name} true`);
    }
  });

  it("ein Nachbau des C64 kostet ungefähr so viel wie das Original in der Herstellung", () => {
    const cost = HardwareManager.calculateModelCost({
      cpu: "MOS 6502", gpu: "Commodore VIC-II", ram: "64KB RAM", sound: "SID 6581", case: { price: 60 },
    }, 1983, 1);
    expect(cost).toBeGreaterThan(120);
    expect(cost).toBeLessThan(190);
  });

  it("trifft die belegten Ladenpreise, wenn Hersteller etwa zwei Drittel davon zahlen", () => {
    const street: [string, number, number, number, number][] = [
      ["EGA Graphics", 1987, 2, 259, 259], ["VGA Graphics", 1989, 1, 339, 339], ["Festplatte 10MB", 1985, 3, 710, 710],
      ["Festplatte 20MB", 1987, 2, 300, 399], ["Festplatte 40MB", 1987, 2, 450, 520], ['Diskettenlaufwerk 5.25"', 1987, 1, 110, 110],
      ["Sound Blaster", 1991, 2, 130, 170], ["VGA Monitor", 1987, 2, 600, 750],
    ];
    for (const [name, y, q, low, high] of street) {
      const p = find(name), price = partPrice(p.type, p.cost, p, y, q);
      expect(`${name} ${price > low * 0.5 && price < high * 0.85}`).toBe(`${name} true`);
    }
  });

  it("das Regal zeigt genau die Preise, mit denen das Spiel rechnet, und sie steigen nie", () => {
    const before = new Map<string, number>();
    for (let i = at(1983, 1); i <= at(1992, 4); i++) {
      const year = Math.floor((i - 1) / 4), quarter = (i - 1) % 4 + 1;
      const shelf = HardwareManager.getAvailableComponents(year, quarter, []).filter(c => c.available);
      const best = (["cpu", "gpu", "memory", "sound", "storage", "display"] as const).map(t => shelf.filter(c => c.type === t).at(-1)!);
      expect(draftUnitCost(best, 60, year, quarter)).toBe(best.reduce((s, c) => s + c.cost, 60));
      for (const c of shelf) {
        expect(c.cost).toBeLessThanOrEqual(before.get(c.name) ?? Infinity);
        before.set(c.name, c.cost);
      }
    }
  });

  it("jedes Jahr bis 1991 kommt etwas Neues", () => {
    for (let y = 1984; y <= 1991; y++) expect(`${y} ${all.some(p => p.year === y)}`).toBe(`${y} true`);
  });
});
