/** Wer ist die Figur? Eingestellte Leute bekommen den Platz, der zu Aufgabe und Vorname passt. */
import { isWomansName, type StaffMember, type StaffRole } from "@/services/StaffService";
import type { Actor } from "./office";
import { type Place, WOMEN } from "./plan";

const SUITS: Record<StaffRole, Place["job"][]> = {
  engineer: ["bench", "code", "office"],
  researcher: ["code", "bench", "office"],
  marketer: ["phone", "lead"],
  support: ["phone", "office", "reception"],
};

export type Identity = { founder: true } | { staff: StaffMember } | { job: Place["job"] | "visitor" };

export function castOf(actors: Pick<Actor, "id" | "person" | "seat">[], staff: StaffMember[]): Map<string, Identity> {
  const cast = new Map<string, Identity>();
  // Wer gegründet hat, steht von der Garage bis zum Campus an derselben Werkbank.
  const founder = actors.find(a => a.person === "a");
  if (founder) cast.set(founder.id, { founder: true });
  for (const member of staff) {
    const woman = isWomansName(member.name);
    const free = actors.filter(a => !cast.has(a.id) && a.person !== "k" && WOMEN.includes(a.person) === woman);
    const place = SUITS[member.role].map(job => free.find(a => a.seat?.job === job)).find(Boolean) ?? free.find(a => !a.seat);
    if (place) cast.set(place.id, { staff: member });
  }
  for (const a of actors) if (!cast.has(a.id)) cast.set(a.id, { job: a.seat?.job ?? "visitor" });
  return cast;
}

/** Was tut die Person gerade? Schlüssel unter `headquarters.doing`. */
export function doingOf(a: Pick<Actor, "loop" | "person" | "seat">): string {
  if (a.loop.startsWith("geh")) return "walking";
  if (a.loop.startsWith("red")) return "talking";
  if (/^(hoer|dreh)/.test(a.loop)) return "listening";
  if (a.loop === "kaffee") return "coffee";
  if (a.loop === "tel") return "phoning";
  if (a.loop === "loet") return "soldering";
  if (a.loop === "mont") return a.seat?.job === "store" ? "packing" : "assembling";
  if (a.loop === "bank") return a.seat?.job === "clean" ? "chips" : "measuring";
  return a.seat?.job === "code" ? "coding" : a.seat?.job === "reception" ? "reception" : "typing";
}
