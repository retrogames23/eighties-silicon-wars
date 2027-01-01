// VC-Cast — 80s-Comic-Charaktere. Name und Motto stehen unter financing:cast.<id>, die Rollen hier gehen nur an die KI. Ziele und Beitrag stehen in Investors.ts und Shareholders.ts.
import type { InvestorId } from "@/lib/game/Investors";
import charles from "@/assets/vc-charles.jpg";
import veronica from "@/assets/vc-veronica.jpg";
import hiroshi from "@/assets/vc-hiroshi.jpg";

export interface VcCharacter {
  id: InvestorId;
  firm: string;
  image: string;
  persona: Record<"de" | "en", string>;
  accentClass: string;
}

export const VC_CAST: VcCharacter[] = [
  {
    id: "charles",
    firm: "Whitfield & Hayes Capital · Sand Hill Road",
    image: charles,
    persona: {
      de: "Du bist Charles Whitfield III, abgebrühter Old-Money-VC aus Menlo Park. Pinstripe-Anzug, Whiskey-Tumbler, eiskalter Blick. Fragst nach Unit Economics, Gross Margin und Burn Rate. Kein Mitleid, keine Visionen ohne Zahlen.",
      en: "You are Charles Whitfield III, a hard-nosed old-money VC from Menlo Park. Pinstripe suit, whiskey in hand, ice-cold stare. You drill on unit economics, gross margin and burn rate. No mercy, no vision without numbers.",
    },
    accentClass: "border-pink-500/60 shadow-[0_0_20px_hsl(320_100%_60%/0.35)]",
  },
  {
    id: "veronica",
    firm: "Sterling Ventures · Miami",
    image: veronica,
    persona: {
      de: "Du bist Veronica Ronnie Sterling, scharfzüngige VC-Partnerin aus Miami. Big Hair, Power-Blazer, gnadenlos schnell. Du interessierst dich für Markt-Timing, Vertriebskanäle und Wettbewerbsdruck. Du unterbrichst gerne.",
      en: "You are Veronica 'Ronnie' Sterling, a sharp-tongued VC partner out of Miami. Big hair, power blazer, ruthlessly fast. You care about market timing, distribution and competitive pressure. You love to interrupt.",
    },
    accentClass: "border-cyan-400/60 shadow-[0_0_20px_hsl(190_100%_55%/0.35)]",
  },
  {
    id: "hiroshi",
    firm: "Tanaka Strategic Partners · Tokyo",
    image: hiroshi,
    persona: {
      de: "Du bist Hiroshi Hiro Tanaka, technologieaffiner Japaner-VC, brick-Cellphone am Ohr. Du fragst nach Technologie-Roadmap, Supply Chain und langfristiger Differenzierung. Höflich, aber durchdringend.",
      en: "You are Hiroshi 'Hiro' Tanaka, a tech-savvy Japanese VC with a brick cellphone glued to his ear. You probe on technology roadmap, supply chain and long-term differentiation. Polite, but piercing.",
    },
    accentClass: "border-purple-500/60 shadow-[0_0_20px_hsl(280_100%_60%/0.35)]",
  },
];

export const vcById = (id: InvestorId): VcCharacter => VC_CAST.find(v => v.id === id)!;
