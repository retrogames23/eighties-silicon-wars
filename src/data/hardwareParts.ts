// Alle Bauteile mit Erscheinen und Einkaufspreis. Belege und Annahmen: docs/hardware-quellen.md

export type PartType = 'cpu' | 'gpu' | 'memory' | 'sound' | 'storage' | 'display';

export interface PartDef {
  /** Steht so in Spielständen und darf sich nie ändern; angezeigt wird `partName()`. */
  name: string;
  performance: number;
  /** Einkaufspreis je Stück beim Erscheinen in Dollar jener Zeit. Was vor 1983 erschien, hat den Preis von Anfang 1983. */
  cost: number;
  descriptionKey: string;
  /** Erstes Quartal, in dem Hersteller es in Serie verbauten. */
  year: number;
  quarter: number;
}

/** Preisverfall je Quartal ab dem Erscheinen. */
export const PRICE_DECAY: Record<PartType, number> = { cpu: 0.05, gpu: 0.07, memory: 0.1, sound: 0.05, storage: 0.07, display: 0.03 };
/** Darunter fällt kein Preis (Anteil am Preis beim Erscheinen). */
const PRICE_FLOOR = 0.2;

/** Einkaufspreis in einem Quartal. Ein Bauteil, das noch nicht erschienen ist, kostet seinen ersten Preis. */
export const partPrice = (type: PartType, cost: number, from: { year: number; quarter: number }, year: number, quarter: number): number => {
  const age = Math.max(0, (year - from.year) * 4 + quarter - from.quarter);
  return Math.round(cost * Math.max(PRICE_FLOOR, (1 - PRICE_DECAY[type]) ** age));
};

export const PARTS: Record<PartType, PartDef[]> = {
  cpu: [
    { name: 'MOS 6502', performance: 15, cost: 15, descriptionKey: 'mos6502', year: 1983, quarter: 1 },
    { name: 'Zilog Z80', performance: 20, cost: 20, descriptionKey: 'zilogZ80', year: 1983, quarter: 1 },
    { name: 'Intel 8086', performance: 35, cost: 60, descriptionKey: 'intel8086', year: 1983, quarter: 1 },
    { name: 'Motorola 68000', performance: 45, cost: 70, descriptionKey: 'motorola68000', year: 1984, quarter: 1 },
    { name: 'Intel 80286', performance: 65, cost: 200, descriptionKey: 'intel80286', year: 1984, quarter: 3 },
    { name: 'Intel 80386', performance: 85, cost: 300, descriptionKey: 'intel80386', year: 1986, quarter: 3 },
    { name: 'Intel 80486', performance: 100, cost: 950, descriptionKey: 'intel80486', year: 1989, quarter: 4 },
  ],
  gpu: [
    { name: 'MOS VIC', performance: 10, cost: 10, descriptionKey: 'mosVic', year: 1983, quarter: 1 },
    { name: 'TI TMS9918', performance: 25, cost: 25, descriptionKey: 'tiTms9918', year: 1983, quarter: 1 },
    { name: 'Atari GTIA', performance: 30, cost: 28, descriptionKey: 'atariGtia', year: 1983, quarter: 1 },
    { name: 'Commodore VIC-II', performance: 35, cost: 30, descriptionKey: 'commodoreVicII', year: 1983, quarter: 1 },
    { name: 'EGA Graphics', performance: 45, cost: 330, descriptionKey: 'egaGraphics', year: 1984, quarter: 4 },
    { name: 'VGA Graphics', performance: 55, cost: 400, descriptionKey: 'vgaGraphics', year: 1987, quarter: 2 },
    { name: 'Super VGA', performance: 70, cost: 360, descriptionKey: 'superVga', year: 1988, quarter: 3 },
  ],
  memory: [
    { name: '4KB RAM', performance: 5, cost: 10, descriptionKey: '4kbRam', year: 1983, quarter: 1 },
    { name: '16KB RAM', performance: 15, cost: 18, descriptionKey: '16kbRam', year: 1983, quarter: 1 },
    { name: '64KB RAM', performance: 35, cost: 45, descriptionKey: '64kbRam', year: 1983, quarter: 1 },
    { name: '256KB RAM', performance: 55, cost: 90, descriptionKey: '256kbRam', year: 1984, quarter: 1 },
    { name: '512KB RAM', performance: 70, cost: 170, descriptionKey: '512kbRam', year: 1984, quarter: 3 },
    { name: '1MB RAM', performance: 85, cost: 160, descriptionKey: '1mbRam', year: 1986, quarter: 1 },
    { name: '2MB RAM', performance: 95, cost: 220, descriptionKey: '2mbRam', year: 1987, quarter: 2 },
    { name: '4MB RAM', performance: 100, cost: 230, descriptionKey: '4mbRam', year: 1990, quarter: 1 },
  ],
  sound: [
    { name: 'PC Speaker', performance: 5, cost: 3, descriptionKey: 'pcSpeaker', year: 1983, quarter: 1 },
    { name: 'AY-3-8910', performance: 25, cost: 10, descriptionKey: 'ay38910', year: 1983, quarter: 1 },
    { name: 'SID 6581', performance: 45, cost: 25, descriptionKey: 'sid6581', year: 1983, quarter: 1 },
    { name: 'Yamaha YM2149', performance: 35, cost: 12, descriptionKey: 'yamahaYm2149', year: 1985, quarter: 3 },
    { name: 'AdLib Sound', performance: 60, cost: 150, descriptionKey: 'adlibSound', year: 1987, quarter: 3 },
    { name: 'Sound Blaster', performance: 75, cost: 160, descriptionKey: 'soundBlaster', year: 1989, quarter: 4 },
    { name: 'Sound Blaster Pro', performance: 90, cost: 200, descriptionKey: 'soundBlasterPro', year: 1991, quarter: 2 },
  ],
  storage: [
    { name: 'Kassettenlaufwerk', performance: 10, cost: 30, descriptionKey: 'cassetteDrive', year: 1983, quarter: 1 },
    { name: 'Diskettenlaufwerk 5.25"', performance: 35, cost: 190, descriptionKey: 'floppy525', year: 1983, quarter: 1 },
    { name: 'Diskettenlaufwerk 3.5"', performance: 50, cost: 210, descriptionKey: 'floppy35', year: 1984, quarter: 1 },
    { name: 'Festplatte 5MB', performance: 60, cost: 650, descriptionKey: 'hardDrive5mb', year: 1983, quarter: 1 },
    { name: 'Festplatte 10MB', performance: 72, cost: 900, descriptionKey: 'hardDrive10mb', year: 1983, quarter: 2 },
    { name: 'Festplatte 20MB', performance: 85, cost: 600, descriptionKey: 'hardDrive20mb', year: 1984, quarter: 3 },
    { name: 'Festplatte 40MB', performance: 95, cost: 330, descriptionKey: 'hardDrive40mb', year: 1987, quarter: 2 },
    { name: 'CD-ROM Drive', performance: 55, cost: 650, descriptionKey: 'cdRomDrive', year: 1986, quarter: 2 },
  ],
  display: [
    { name: 'RF Modulator', performance: 15, cost: 10, descriptionKey: 'rfModulator', year: 1983, quarter: 1 },
    { name: 'Composite Monitor', performance: 35, cost: 100, descriptionKey: 'compositeMonitor', year: 1983, quarter: 1 },
    { name: 'RGB Monitor', performance: 65, cost: 400, descriptionKey: 'rgbMonitor', year: 1983, quarter: 1 },
    { name: 'EGA Monitor', performance: 75, cost: 560, descriptionKey: 'egaMonitor', year: 1984, quarter: 4 },
    { name: 'Multisync Monitor', performance: 80, cost: 530, descriptionKey: 'multisyncMonitor', year: 1985, quarter: 4 },
    { name: 'VGA Monitor', performance: 90, cost: 430, descriptionKey: 'vgaMonitor', year: 1987, quarter: 2 },
  ],
};
