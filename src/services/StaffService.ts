// Mitarbeiter-System einer Partie: Bewerber-Pool, Team-Aggregat und Moral.
// Das Team liegt im Spielstand (siehe Playthrough.ts), hier nur reine Funktionen.
// Wirkung des Teams: BudgetRules.effectiveSpend — Geld ohne passende Leute verpufft.

export type StaffRole = "engineer" | "marketer" | "support" | "researcher";

export interface StaffMember {
  id: string;
  name: string;
  role: StaffRole;
  specialty: string;
  skill: number;            // 1..100
  salary_per_quarter: number;
  morale: number;           // 0..100
  hired_year: number;
  hired_quarter: number;
}

export interface Candidate {
  /** Stabil je Partie und Quartal — wer eingestellt ist, bewirbt sich nicht erneut. */
  id: string;
  name: string;
  role: StaffRole;
  specialty: string;
  skill: number;
  salary_per_quarter: number;
}

export interface StaffAggregate {
  totalSalary: number;
  headcount: number;
  byRole: Record<StaffRole, number>;
  byRoleSumSkill: Record<StaffRole, number>;
  averageMorale: number;
}

// ------- Seeded RNG (deterministisch pro Quartal) -------
function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------- Daten-Pools -------
const FIRST_NAMES = [
  "James","Mary","John","Patricia","Robert","Jennifer","Michael","Linda","William","Elizabeth",
  "David","Barbara","Richard","Susan","Joseph","Jessica","Thomas","Sarah","Charles","Karen",
  "Christopher","Nancy","Daniel","Lisa","Matthew","Betty","Anthony","Margaret","Mark","Sandra",
];
/** In FIRST_NAMES wechseln sich Männer- und Frauennamen ab. */
export const isWomansName = (name: string): boolean => FIRST_NAMES.indexOf(name.split(" ")[0]) % 2 === 1;
const LAST_NAMES = [
  "Smith","Johnson","Williams","Brown","Jones","Garcia","Miller","Davis","Rodriguez","Martinez",
  "Hernandez","Lopez","Wilson","Anderson","Thomas","Taylor","Moore","Jackson","Martin","Lee",
  "Perez","Thompson","White","Harris","Clark","Lewis","Robinson","Walker","Young","Allen",
];

// Specialty values are stable English slugs; UI translates via i18n.
const SPECIALTIES: Record<StaffRole, string[]> = {
  engineer:   ["Hardware Logic","BIOS / Firmware","Mainboard Layout","Drivers","Storage I/O"],
  marketer:   ["Ad Campaigns","Retailer Network","Trade Shows","Print Ads","Direct Sales"],
  support:    ["Phone Hotline","Repair Service","Training","Documentation","Complaints"],
  researcher: ["CPU Architecture","Graphics Research","Sound Synthesis","Memory Tech","Networking"],
};

// Era-skalierte Gehälter — 1983er Geld ist günstiger als 1995er Geld.
// Steilere Kurve: 1983 ≈ 1.0, 1989 ≈ 1.5, 1995 ≈ 2.0 — Wachstum wird zur Entscheidung.
function eraSalaryFactor(year: number): number {
  return 1 + Math.max(0, year - 1983) * 0.085;
}

function baseSalaryForRole(role: StaffRole): number {
  switch (role) {
    case "engineer":   return 12000;
    case "researcher": return 14000;
    case "marketer":   return 9000;
    case "support":    return 6500;
  }
}

// ------- Public API -------
export const StaffService = {
  generateCandidates(year: number, quarter: number, seedKey: string, count = 5): Candidate[] {
    const rng = mulberry32(hashSeed(`${seedKey}-${year}-${quarter}`));
    const factor = eraSalaryFactor(year);
    const roles: StaffRole[] = ["engineer","marketer","support","researcher"];
    // Ab 1986 tauchen gelegentlich Senior-Bewerber:innen (Skill 70..95) auf.
    const seniorChance = year >= 1986 ? 0.35 : 0.05;
    return Array.from({ length: count }).map((_, i) => {
      // Jede Rolle ist mindestens einmal dabei: Ohne passende Leute verpufft das
      // Budget, also darf niemand am Bewerberpool scheitern.
      const role = roles[i] ?? roles[Math.floor(rng() * roles.length)];
      const first = FIRST_NAMES[Math.floor(rng() * FIRST_NAMES.length)];
      const last  = LAST_NAMES[Math.floor(rng() * LAST_NAMES.length)];
      const isSenior = rng() < seniorChance;
      const skill = isSenior
        ? Math.round(70 + rng() * 25)   // 70..95
        : Math.round(30 + rng() * 50);  // 30..80
      const specs = SPECIALTIES[role];
      const specialty = specs[Math.floor(rng() * specs.length)];
      // Gehalt skaliert mit Skill und Ära, plus ±10% Rauschen. Seniors kosten extra.
      const base = baseSalaryForRole(role) * factor;
      const skillMul = 0.6 + (skill / 100) * 0.9;       // 0.6..1.5
      const seniorMul = isSenior ? 1.15 : 1.0;
      const noise = 0.9 + rng() * 0.2;
      const salary = Math.round((base * skillMul * seniorMul * noise) / 100) * 100;
      return { id: `staff-${year}-${quarter}-${i}`, name: `${first} ${last}`, role, specialty, skill, salary_per_quarter: salary };
    });
  },

  hire(c: Candidate, year: number, quarter: number): StaffMember {
    return { ...c, morale: 75, hired_year: year, hired_quarter: quarter };
  },

  aggregate(staff: StaffMember[]): StaffAggregate {
    const byRole: Record<StaffRole, number> = { engineer:0, marketer:0, support:0, researcher:0 };
    const byRoleSumSkill: Record<StaffRole, number> = { engineer:0, marketer:0, support:0, researcher:0 };
    let totalSalary = 0;
    let moraleSum = 0;
    for (const s of staff) {
      byRole[s.role]++;
      byRoleSumSkill[s.role] += s.skill;
      totalSalary += s.salary_per_quarter;
      moraleSum += s.morale;
    }
    return {
      headcount: staff.length,
      totalSalary,
      byRole,
      byRoleSumSkill,
      averageMorale: staff.length ? Math.round(moraleSum / staff.length) : 0,
    };
  },

  /** Moral nach dem Zahltag: volles Konto +2, Gehalt auf Pump −15. */
  afterPayday(team: StaffMember[], paidInFull: boolean): StaffMember[] {
    const delta = paidInFull ? 2 : -15;
    return team.map(m => ({ ...m, morale: Math.max(0, Math.min(100, m.morale + delta)) }));
  },
};
