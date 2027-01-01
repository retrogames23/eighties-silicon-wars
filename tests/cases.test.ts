// Jedes Gehäuse im Katalog muss in einer Partie auch baubar sein und einen Namen haben.
import { describe, expect, it } from "vitest";
import { COMPUTER_CASE_DEFS, isCaseAvailable } from "@/data/computerCases";
import { FINAL_YEAR } from "@/lib/game/GameEnd";
import de from "../public/locales/de/hardware.json";
import en from "../public/locales/en/hardware.json";

describe("Gehäuse", () => {
  it("sind alle spätestens ein Jahr vor Spielende zu haben", () => {
    for (const def of COMPUTER_CASE_DEFS) expect({ id: def.id, da: isCaseAvailable(def, FINAL_YEAR - 1, 4) }).toEqual({ id: def.id, da: true });
  });

  it("heißen in beiden Sprachen etwas", () => {
    for (const { cases } of [de, en]) {
      const keys = COMPUTER_CASE_DEFS.map(d => d.nameKey.split(".")[1]).sort();
      expect(Object.keys(cases).sort()).toEqual(keys);
    }
  });
});
