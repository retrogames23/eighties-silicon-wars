// The painted picture of every chassis, closed and opened (same view, same table).
import beigeTower from '@/assets/workbench/case-beige-tower.webp';
import blackDesktop from '@/assets/workbench/case-black-desktop.webp';
import gamerRgb from '@/assets/workbench/case-gamer-rgb.webp';
import retroWood from '@/assets/workbench/case-retro-wood.webp';
import premiumMetal from '@/assets/workbench/case-premium-metal.webp';
import compactMini from '@/assets/workbench/case-compact-mini.webp';
import beigeBreadbox from '@/assets/workbench/case-beige-breadbox.webp';
import beigePizzabox from '@/assets/workbench/case-beige-pizzabox.webp';
import insideBeigeTower from '@/assets/workbench/inside-beige-tower.webp';
import insideBlackDesktop from '@/assets/workbench/inside-black-desktop.webp';
import insideGamerRgb from '@/assets/workbench/inside-gamer-rgb.webp';
import insideRetroWood from '@/assets/workbench/inside-retro-wood.webp';
import insidePremiumMetal from '@/assets/workbench/inside-premium-metal.webp';
import insideCompactMini from '@/assets/workbench/inside-compact-mini.webp';
import insideBeigeBreadbox from '@/assets/workbench/inside-beige-breadbox.webp';
import insideBeigePizzabox from '@/assets/workbench/inside-beige-pizzabox.webp';

export interface CaseArt {
  closed: string;
  open: string;
}

const CASE_ART: Record<string, CaseArt> = {
  'beige-breadbox': { closed: beigeBreadbox, open: insideBeigeBreadbox },
  'beige-pizzabox': { closed: beigePizzabox, open: insideBeigePizzabox },
  'beige-tower': { closed: beigeTower, open: insideBeigeTower },
  'black-desktop': { closed: blackDesktop, open: insideBlackDesktop },
  'gamer-rgb': { closed: gamerRgb, open: insideGamerRgb },
  'retro-wood': { closed: retroWood, open: insideRetroWood },
  'premium-metal': { closed: premiumMetal, open: insidePremiumMetal },
  'compact-mini': { closed: compactMini, open: insideCompactMini },
};

export const caseArt = (caseId: string): CaseArt => CASE_ART[caseId] ?? CASE_ART['beige-breadbox'];
