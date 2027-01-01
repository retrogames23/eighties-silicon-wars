// The painted picture of every chassis, closed and opened (same view, same table).
import beigeTower from '@/assets/workbench/case-beige-tower.webp';
import blackDesktop from '@/assets/workbench/case-black-desktop.webp';
import gameWedge from '@/assets/workbench/case-game-wedge.webp';
import retroWood from '@/assets/workbench/case-retro-wood.webp';
import proWorkstation from '@/assets/workbench/case-pro-workstation.webp';
import compactMini from '@/assets/workbench/case-compact-mini.webp';
import beigeBreadbox from '@/assets/workbench/case-beige-breadbox.webp';
import beigePizzabox from '@/assets/workbench/case-beige-pizzabox.webp';
import insideBeigeTower from '@/assets/workbench/inside-beige-tower.webp';
import insideBlackDesktop from '@/assets/workbench/inside-black-desktop.webp';
import insideGameWedge from '@/assets/workbench/inside-game-wedge.webp';
import insideRetroWood from '@/assets/workbench/inside-retro-wood.webp';
import insideProWorkstation from '@/assets/workbench/inside-pro-workstation.webp';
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
  'game-wedge': { closed: gameWedge, open: insideGameWedge },
  'retro-wood': { closed: retroWood, open: insideRetroWood },
  'pro-workstation': { closed: proWorkstation, open: insideProWorkstation },
  'compact-mini': { closed: compactMini, open: insideCompactMini },
};

export const caseArt = (caseId: string): CaseArt => CASE_ART[caseId] ?? CASE_ART['beige-breadbox'];
