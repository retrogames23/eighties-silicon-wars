import { describe, it, expect } from "bun:test";
import { readFileSync } from "node:fs";
import i18next from "i18next";
import { chipText } from "@/utils/chipText";
import { calculateLoanOffer } from "@/types/financing";

const read = (lang: string, ns: string) => JSON.parse(readFileSync(`public/locales/${lang}/${ns}.json`, "utf8"));
const translator = async (lang: string) => {
  const i18n = i18next.createInstance();
  await i18n.init({ lng: lang, resources: { [lang]: { hardware: read(lang, "hardware"), financing: read(lang, "financing"), toast: read(lang, "toast") } } });
  return i18n.t;
};

describe("Texte in beiden Sprachen", () => {
  it("beschreibt eigene Chips in der Sprache des Spielers", async () => {
    const chip = { type: "gpu", year: 1983, quarter: 4, performance: 42, launchCost: 22 };
    expect(chipText(await translator("de"), chip)).toBe("Eigener Grafikchip von 1983, 31 % mehr Leistung fürs Geld als am Markt");
    expect(chipText(await translator("en"), chip)).toBe("Your own graphics chip from 1983, 31% more performance for the money than the market");
  });

  it("nennt jeden Grund für einen abgelehnten Kredit", async () => {
    const refused = [calculateLoanOffer(10, 1984, [], 0), calculateLoanOffer(60, 1984, [1000, 1000, 1000, 1000], 1e9)].flatMap(o => o.reasons);
    expect([...new Set(refused)].sort()).toEqual(["debt", "quarters", "reputation", "revenue"]);
    for (const lang of ["de", "en"]) {
      const t = await translator(lang);
      for (const r of refused) expect(t(`financing:loan.refusals.${r}`)).not.toContain("refusals");
    }
  });

  it("zählt Quartale in Einzahl und Mehrzahl", async () => {
    const t = await translator("de");
    expect(t("toast:model.startedDesc", { name: "Eins", count: 1 })).toContain("ein Quartal.");
    expect(t("toast:model.startedDesc", { name: "Eins", count: 2 })).toContain("2 Quartale.");
  });
});
