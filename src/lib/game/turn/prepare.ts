// Schritt 1: Womit das Quartal beginnt — Budgets, Geräte, Forschung, Krisen und Teilepreise.
import { newsForQuarter } from "@/data/NewsEvents";
import { AREA_TO_ROLE, capForArea, effectiveSpend, type BudgetArea } from "@/lib/game/BudgetRules";
import { attemptCustomChip } from "@/lib/game/CustomChips";
import { getDifficultyFromGameState, getActiveCrises } from "@/lib/game/Difficulty";
import * as LateGame from "@/lib/game/LateGame";
import type { RivalUnitHistory } from "@/lib/game/MarketShare";
import { advanceDevelopment, obsolescence } from "@/lib/game/ModelDevelopment";
import { activeWorldEvents as eventsInEffect } from "@/lib/game/Playthrough";
import { knownChips, pactParts } from "@/lib/game/Pacts";
import { advanceMegaProjects, projectFirm } from "@/lib/game/Projects";
import { investorHelp } from "@/lib/game/Shareholders";
import * as Supply from "@/lib/game/Supply";
import { worldEventsToSimEffects } from "@/lib/game/WorldDirector";
import { quarterSeed, quarterRng } from "@/lib/game/rng";
import { StaffService } from "@/services/StaffService";
import { HardwareManager } from "@/utils/HardwareManager";
import type { TurnState } from "./types";

export function prepareQuarter(gameState: TurnState) {
  const { budget, models, company } = gameState;
  const diff = getDifficultyFromGameState(gameState);

  // Verkäufe der letzten Quartale, Spieler und Rivalen (für Marktanteile).
  const prevUnitHistory: number[] = gameState.unitHistory ?? [];
  const prevRivalHistory: RivalUnitHistory = gameState.rivalUnitHistory ?? {};

  // Eigene Chips für alle Bauteil-Abfragen dieser Partie bekannt machen.
  HardwareManager.setCustomChips(knownChips(gameState));

  // Wirksames Budget: Geld ohne passende Leute verpufft, über der Team-
  // Kapazität wirkt es nur noch gebremst. Bezahlt wird immer das volle Budget.
  const team = gameState.staff ?? [];
  const staff = StaffService.aggregate(team);
  const effective = (area: BudgetArea) =>
    effectiveSpend(budget[area] ?? 0, capForArea(area, staff), staff.byRole[AREA_TO_ROLE[area]] > 0);
  const effectiveBudget = {
    marketing: effective('marketing'),
    development: effective('development'),
    research: effective('research'),
    support: effective('support'),
  };

  // 2. Entwicklungsfortschritt aktualisieren
  const updatedModels = advanceDevelopment(
    models, effectiveBudget.development, gameState.year, gameState.quarter,
  );

  // Preisverfall: Single Source of Truth ist EconomyModel.calculateBOMCostsWithDecay
  // (wird pro Modell in der Sales-Sim angewandt). Der frühere PriceDecayManager-Call
  // war ein console.log-Stub und wurde entfernt.

  // Wende Obsoleszenz auf bestehende Modelle an
  const modelsWithObsolescence = updatedModels.map(model => {
    if (model.status === 'released' && model.releaseYear && model.releaseQuarter) {
      const obsolescenceInfo = obsolescence(
        model.releaseYear,
        model.releaseQuarter,
        gameState.year,
        gameState.quarter
      );

      return {
        ...model,
        obsolescenceFactorCurrent: obsolescenceInfo.factor,
        quartersSinceRelease: obsolescenceInfo.quarters
      };
    }
    return model;
  });

  // 3. Custom Hardware Development
  const totalResearchSpent = (gameState.totalResearchSpent || 0) + effectiveBudget.research;
  const newCustomChip = attemptCustomChip(
    gameState.year,
    gameState.quarter,
    gameState.customChips ?? [],
    totalResearchSpent,
    quarterRng('chips', gameState.year, gameState.quarter, gameState.seedSalt),
  );

  // 4. NEWS EVENTS
  const newsEvents = newsForQuarter(gameState.year, gameState.quarter, gameState.seedSalt);

  // 5b. KI-Welt-Events (LLM-Narrativ, geclampt) → Sim-Multiplikatoren.
  //     Das LLM liefert nur Stärke/Segmente; die Wirkung rechnet worldEventsToSimEffects.
  const activeWorldEvents = eventsInEffect(gameState.worldEvents);
  const worldFx = worldEventsToSimEffects(activeWorldEvents);
  let demandMultiplier = 1;
  const segmentDemandMultiplier: Partial<Record<'gamer' | 'business' | 'workstation', number>> = worldFx.segmentDemandMultiplier;

  // 5b-2. Deterministischer Krisenkalender (Single Source für Live-Spiel und
  //       Headless-Balance-Runner). Wirkt zusätzlich zu LLM-/DB-Events.
  const crisisState = getActiveCrises(diff, gameState.year, gameState.quarter);
  demandMultiplier *= crisisState.demandMultiplier;
  // Teilemarkt: ein Tagespreis für alle Firmen.
  const parts = Supply.partsMarket(diff, gameState.year, gameState.quarter, gameState.seedSalt, worldFx.bomMultiplier);
  const activeCrisisKeys = crisisState.active.map(c => c.key);

  // 5c. Großprojekte und Preiskriege.
  const prevPriceWars: LateGame.PriceWar[] = gameState.priceWars ?? [];
  const megaRun = advanceMegaProjects(
    gameState.megaProjects ?? {}, projectFirm(gameState.revenueHistory, 0).yearRevenue,
  );
  // Was Investoren mitbringen, wirkt auf dieselben Größen wie die Großprojekte.
  const help = investorHelp(gameState.vcRounds);
  const megaFx = {
    ...megaRun.effects,
    pullMultiplier: megaRun.effects.pullMultiplier * help.pull,
    bomMultiplier: megaRun.effects.bomMultiplier * help.parts * pactParts(gameState.pacts),
  };
  const bomMultiplier = parts.index * megaFx.bomMultiplier;

  // 5d. Deterministischer Quartals-Seed (Anti-Save-Scumming) inkl. Spiel-Salt.
  const rngSeed = quarterSeed(null, gameState.year, gameState.quarter, gameState.seedSalt);

  // Segment-Reputation: Marken werden pro Zielgruppe wahrgenommen.
  const prevSegmentReputation: Record<string, number> = {
    gamer: company.segmentReputation?.gamer ?? company.reputation ?? 50,
    business: company.segmentReputation?.business ?? company.reputation ?? 50,
    workstation: company.segmentReputation?.workstation ?? company.reputation ?? 50,
  };

  return {
    diff, prevUnitHistory, prevRivalHistory, team, staff, effectiveBudget, modelsWithObsolescence,
    totalResearchSpent, newCustomChip, newsEvents, activeWorldEvents, demandMultiplier,
    segmentDemandMultiplier, crisisState, parts, activeCrisisKeys, prevPriceWars, megaRun, help,
    megaFx, bomMultiplier, rngSeed, prevSegmentReputation,
  };
}

export type Setup = ReturnType<typeof prepareQuarter>;
