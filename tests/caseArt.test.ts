// Das Bild auf der Werkbank zeigt einen Monitor nur, wenn einer zum Rechner gehört.

import { describe, expect, it } from "vitest";
import { caseArt, hasBuiltInScreen } from "@/components/development/machine/caseArt";
import { getComputerCases } from "@/data/computerCases";

describe("Gehäusebilder", () => {
  for (const { id } of getComputerCases(((k: string) => k) as never, 1992, 4)) {
    it(`${id}: ohne Monitor ein anderes Bild, außer er steckt im Gehäuse`, () => {
      for (const view of ["closed", "open"] as const) {
        expect(caseArt(id, false)[view] === caseArt(id, true)[view]).toBe(hasBuiltInScreen(id));
      }
    });
  }
});
