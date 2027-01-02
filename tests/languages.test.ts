import { mailLanguage } from "../supabase/functions/_shared/email-templates/language";
import { describe, it, expect } from "bun:test";
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import i18next from "i18next";
import { emptyMarket } from "@/lib/game/MarketView";
import { reviewDevice } from "@/lib/game/Review";
import { caseAspect } from "@/lib/game/Market";
import { FILLER_NEWS, NEWS_EVENTS } from "@/data/NewsEvents";
import { VC_CAST } from "@/lib/vcCharacters";
import { HardwareManager } from "@/utils/HardwareManager";
import { authError } from "@/utils/authError";
import { partName } from "@/utils/partName";

const LANGUAGES = ["de", "en"] as const;
const namespaces = readdirSync("public/locales/de").filter(f => f.endsWith(".json")).map(f => f.slice(0, -5));
const read = (lang: string, ns: string) => JSON.parse(readFileSync(`public/locales/${lang}/${ns}.json`, "utf8"));
const flat = (o: Record<string, unknown>, p = ""): [string, string][] =>
  Object.entries(o).flatMap(([k, v]) => typeof v === "object" && v ? flat(v as Record<string, unknown>, `${p}${k}.`) : [[p + k, String(v)] as [string, string]]);
const instance = async (lang: string) => {
  const i18n = i18next.createInstance();
  await i18n.init({ lng: lang, resources: { [lang]: Object.fromEntries(namespaces.map(ns => [ns, read(lang, ns)])) } });
  return i18n;
};

/** Jedes Gerät, das sich aus den Teilen eines Jahres bauen lässt, in groben Schritten. */
const reports = () => {
  const found = [];
  for (const year of [1983, 1986, 1989, 1992]) {
    const market = emptyMarket(year, 4);
    const parts = HardwareManager.getAvailableComponents(year, 4).filter(c => c.available);
    const of = (type: string) => parts.filter(c => c.type === type).map(c => c.name);
    const ends = (names: string[]) => [...new Set([names[0], names[Math.floor(names.length / 2)], names.at(-1)!])];
    for (const cpu of ends(of("cpu"))) for (const gpu of ends(of("gpu"))) for (const ram of ends(of("memory"))) for (const sound of ends(of("sound")))
      for (const accessories of [[], [of("storage")[0], of("display")[0]], [of("storage").at(-1)!, of("display").at(-1)!]])
        for (const look of [50, 60, 85])
          found.push(reviewDevice(
            { id: "x", cpu, gpu: accessories.length ? gpu : undefined, ram, sound, accessories, price: 900, case: { quality: look, design: look }, releaseYear: year, releaseQuarter: 4 }, market));
  }
  return found;
};

describe("Jeder Text in beiden Sprachen", () => {
  it("hat dieselben Platzhalter in Deutsch und Englisch", () => {
    const placeholders = (s: string) => [...new Set(s.match(/\{\{\s*[\w.]+/g) ?? [])].sort().join();
    for (const ns of namespaces) {
      const en = new Map(flat(read("en", ns)));
      for (const [key, text] of flat(read("de", ns))) expect(`${ns}:${key} ${placeholders(en.get(key) ?? "")}`).toBe(`${ns}:${key} ${placeholders(text)}`);
    }
  });

  it("enthält im Englischen kein Deutsch", () => {
    const german = /[äöüßÄÖÜ„]|\b(und|oder|nicht|ist|der|das|mit|für|Gerät|Geräte|Umsatz|Gewinn|Runde)\b/;
    for (const ns of namespaces) for (const [key, text] of flat(read("en", ns)))
      if (key !== "switchToGerman" && !/Deutsch/.test(text)) expect(`${ns}:${key} ${german.test(text) ? text : ""}`).toBe(`${ns}:${key} `);
  });

  it("setzt vor das Prozentzeichen im Deutschen ein Leerzeichen, im Englischen keins", () => {
    for (const ns of namespaces) {
      expect(flat(read("de", ns)).filter(([, text]) => /[\d}]%/.test(text))).toEqual([]);
      expect(flat(read("en", ns)).filter(([, text]) => /[\d}]\s%/.test(text))).toEqual([]);
    }
  });

  it("hält sich an die Begriffe des Glossars", () => {
    const check = spawnSync("node", ["scripts/i18n-glossary-validator.js"], { encoding: "utf8" });
    expect(check.status === 0 ? "" : check.stdout).toBe("");
  });

  for (const lang of LANGUAGES) {
    it(`übersetzt jeden Testbericht (${lang})`, async () => {
      const i18n = await instance(lang);
      const keys = new Set<string>();
      for (const r of reports()) {
        for (const a of r.audiences) {
          keys.add(`reviews:rating.${a.rating}`).add(`reports:segments.${a.segment}`).add(`reviews:case.${caseAspect(a.segment)}.${a.caseFit}`);
          a.deductions.forEach(d => keys.add(`reviews:deduction.${d.reason}`));
        }
        r.verdict.forEach(k => keys.add(`reviews:verdict.${k}`));
      }
      expect(keys.size).toBeGreaterThan(25);
      expect([...keys].filter(k => !i18n.exists(k))).toEqual([]);
    });

    it(`übersetzt Nachrichten, Bauteile und Investoren (${lang})`, async () => {
      const i18n = await instance(lang);
      const keys = [
        ...NEWS_EVENTS.flatMap(n => [`news:static.${n.id}.headline`, `news:static.${n.id}.content`]),
        ...FILLER_NEWS.flatMap(n => [`news:headlines.${n.key}`, `news:content.${n.key}`]),
        ...VC_CAST.map(v => `financing:cast.${v.id}.name`),
        ...HardwareManager.getAvailableComponents(1992, 4).filter(c => c.type === "storage" || c.type === "display").map(c => `hardware:names.${HardwareManager.partKey(c.name)}`),
      ];
      expect(keys.filter(k => !i18n.exists(k))).toEqual([]);
    });
  }

  it("zeigt Bauteile in der Sprache des Spielers, auch aus alten Spielständen", async () => {
    const t = (await instance("en")).t;
    expect(partName(t, "Festplatte 10MB")).toBe("10 MB hard drive");
    expect(partName(t, "Intel 8088")).toBe("Intel 8088");
    expect(partName(t, "Phoenix CPU-1984")).toBe("Phoenix CPU-1984");
  });

  it("zeigt nie die englischen Worte des Anmeldeservers", async () => {
    const t = (await instance("de")).t;
    expect(authError(t, { code: "email_not_confirmed", message: "Email not confirmed" })).toContain("noch nicht bestätigt");
    expect(authError(t, { code: "something_new", message: "Some english text" })).toContain("später noch einmal");
    expect(authError(t, undefined)).toContain("später noch einmal");
  });
});

describe("Konto-Mails", () => {
  const link = (target: string) => `https://x.test/verify?token=1&type=signup&redirect_to=${encodeURIComponent(target)}`;

  it("lesen die Sprache aus dem Ziel des Links", () => {
    expect(mailLanguage(link("https://computertycoon.app/?lang=de"))).toBe("de");
    expect(mailLanguage(link("https://computertycoon.app/?lang=en"))).toBe("en");
  });

  it("enthalten beide Sprachen, wenn sie fehlt oder unbekannt ist", () => {
    for (const url of [null, "", "kein Link", "https://x.test/verify?token=1", link("https://computertycoon.app/"), link("https://computertycoon.app/?lang=fr")]) {
      expect(mailLanguage(url)).toBeUndefined();
    }
  });
});
