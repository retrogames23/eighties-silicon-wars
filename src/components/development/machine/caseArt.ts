// The painted picture of every chassis, closed and opened, with and without a monitor (same view, same table).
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
import caseBeigeTowerNoMonitor from '@/assets/workbench/case-beige-tower-no-monitor.webp';
import caseBlackDesktopNoMonitor from '@/assets/workbench/case-black-desktop-no-monitor.webp';
import caseGameWedgeNoMonitor from '@/assets/workbench/case-game-wedge-no-monitor.webp';
import caseRetroWoodNoMonitor from '@/assets/workbench/case-retro-wood-no-monitor.webp';
import caseProWorkstationNoMonitor from '@/assets/workbench/case-pro-workstation-no-monitor.webp';
import caseBeigeBreadboxNoMonitor from '@/assets/workbench/case-beige-breadbox-no-monitor.webp';
import caseBeigePizzaboxNoMonitor from '@/assets/workbench/case-beige-pizzabox-no-monitor.webp';
import insideBeigeTowerNoMonitor from '@/assets/workbench/inside-beige-tower-no-monitor.webp';
import insideBlackDesktopNoMonitor from '@/assets/workbench/inside-black-desktop-no-monitor.webp';
import insideGameWedgeNoMonitor from '@/assets/workbench/inside-game-wedge-no-monitor.webp';
import insideRetroWoodNoMonitor from '@/assets/workbench/inside-retro-wood-no-monitor.webp';
import insideProWorkstationNoMonitor from '@/assets/workbench/inside-pro-workstation-no-monitor.webp';
import insideBeigeBreadboxNoMonitor from '@/assets/workbench/inside-beige-breadbox-no-monitor.webp';
import insideBeigePizzaboxNoMonitor from '@/assets/workbench/inside-beige-pizzabox-no-monitor.webp';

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

/** The same pictures for a computer sold without a monitor. */
const NO_MONITOR_ART: Record<string, CaseArt> = {
  'beige-tower': { closed: caseBeigeTowerNoMonitor, open: insideBeigeTowerNoMonitor },
  'black-desktop': { closed: caseBlackDesktopNoMonitor, open: insideBlackDesktopNoMonitor },
  'game-wedge': { closed: caseGameWedgeNoMonitor, open: insideGameWedgeNoMonitor },
  'retro-wood': { closed: caseRetroWoodNoMonitor, open: insideRetroWoodNoMonitor },
  'pro-workstation': { closed: caseProWorkstationNoMonitor, open: insideProWorkstationNoMonitor },
  'beige-breadbox': { closed: caseBeigeBreadboxNoMonitor, open: insideBeigeBreadboxNoMonitor },
  'beige-pizzabox': { closed: caseBeigePizzaboxNoMonitor, open: insideBeigePizzaboxNoMonitor },
};

/** The picture tube is part of this case, whatever display is chosen. */
export const hasBuiltInScreen = (caseId?: string): boolean => caseId === 'compact-mini';

export const caseArt = (caseId: string, monitor: boolean): CaseArt => {
  const id = caseId in CASE_ART ? caseId : 'beige-breadbox';
  return monitor || hasBuiltInScreen(id) ? CASE_ART[id] : NO_MONITOR_ART[id];
};
