# Bauteile: Erscheinen und Preise

Die Werte stehen in `src/data/hardwareParts.ts`. Diese Seite nennt, worauf sie beruhen.

## Regeln

- **Erscheinen:** das erste Quartal, in dem Hersteller das Teil in Serie verbauten, nicht die Ankündigung. Was es vor 1983 gab, ist von Anfang an zu haben.
- **Preis:** Einkaufspreis je Stück für einen Hersteller, in Dollar jener Zeit. Für Karten, Laufwerke und Monitore sind nur Ladenpreise überliefert; angenommen sind rund zwei Drittel davon.
- **Verfall:** je Quartal ab dem Erscheinen (`PRICE_DECAY`), höchstens bis auf ein Fünftel. Die Raten sind so gewählt, dass spätere belegte Preise ungefähr getroffen werden.
- **Kaufkraft:** Käufer zahlen in Dollar jener Zeit, ohne Teuerungsaufschlag.

`tests/hardwareParts.test.ts` prüft Daten und Preise.

## Belegt

Geprüft wurden Zusammenfassungen von Suchergebnissen, nicht die Originalseiten: Sie waren beim Nachschlagen nicht erreichbar.

| Teil | Beleg |
| --- | --- |
| Intel 80286 | 1982 zu 360 $ vorgestellt; IBM PC AT 1984. ([Polsson](https://www.islandnet.com/~kpolsson/micropro/proc1980.htm), [Low End Mac](https://lowendmac.com/2005/the-overpriced-mac-in-1984/)) |
| Intel 80386 | Oktober 1985, 299 $; Compaq Deskpro 386 im September 1986. ([Computing History](https://www.computinghistory.org.uk/det/6192/Intel-introduces-the-80386-microprocessor/), [Wikipedia](https://en.wikipedia.org/wiki/Compaq_Deskpro_386), [Preis: Scribd](https://www.scribd.com/document/235539827/80386)) |
| Intel 80486 | April 1989 angekündigt, Serie ab dem vierten Quartal. ([Wikipedia](https://en.wikipedia.org/wiki/I486)) |
| Motorola 68000 | Macintosh im Januar 1984; Chip um 15 $ (Forumsbeitrag), im Spiel mit Zusatzchips 70 $. ([SemiWiki](https://www.semiwiki.com/forum/goto/post?id=48446)) |
| EGA-Karte | September 1984 angekündigt, über 500 $; 259 $ im Jahr 1987. ([Custom PC](https://www.custompc.com/retro-tech/ega-graphics), [Micro Cornucopia](https://bitsavers.trailing-edge.com/magazines/Micro_Cornucopia/Micro_Cornucopia_36_Jun87.pdf)) |
| VGA-Karte | April 1987, 599 $; 339 $ um 1988/89. ([IEEE Computer Society](https://www.computer.org/publications/tech-news/chasing-pixels/Famous-Graphics-Chips-IBMs-VGA)) |
| Super VGA | erste Karten 1987, verbreitet 1988. ([Wikipedia](https://en.wikipedia.org/wiki/Super_VGA)) |
| Arbeitsspeicher | je MB rund 685 $ (1983), 451 $ (1984), 385 $ (1985), 178 $ (1986), 107 $ (1988). ([Zusammenstellung nach McCallum](https://github.com/fromknowware/memory-index/blob/main/research/ram-prices.md)) |
| AdLib | August 1987, 219,99 $. ([DOS Days](https://dosdays.co.uk/topics/Manufacturers/adlib.php)) |
| Sound Blaster | November 1989; 1991 im Laden 130 bis 170 $. ([Custom PC](https://custompc.raspberrypi.org/articles/the-sound-blaster-story), [Nerdly Pleasures](https://nerdlypleasures.blogspot.com.es/2013/05/how-much-do-we-pay-for-sound-hardware.html)) |
| Sound Blaster Pro | Mai 1991, andere Quellen nennen November. ([DOS Days](https://www.dosdays.co.uk/topics/Manufacturers/sb_sbpro.php)) |
| Festplatten | 10 MB rund 710 $ (1985); 20 MB 300 bis 399 $ (1987); 40 MB 450 bis 520 $ (1987). ([Little Tech Shoppe](https://epe.lac-bac.gc.ca/100/205/300/nova_scotias_electronic_attic/07-04-09/www.littletechshoppe.com/ns1625/winchest.html), [Micro Cornucopia](https://bitsavers.trailing-edge.com/magazines/Micro_Cornucopia/Micro_Cornucopia_36_Jun87.pdf), [OS/2 Museum](https://www.os2museum.com/wp/?p=5579)) |
| Diskettenlaufwerk 5,25" | 110 $ im Jahr 1987. ([Micro Cornucopia](http://bitsavers.informatik.uni-stuttgart.de/magazines/Micro_Cornucopia/Micro_Cornucopia_34_Feb87.pdf)) |
| CD-ROM | 1985/86 etwa 700 bis 1.500 $, 1991 rund 300 $. ([Dave Farquhar](https://dfarq.homeip.net/first-cd-rom-drive-philips-cm-100/)) |
| EGA-Monitor | IBM 5154, 850 $. ([Vogons](https://www.vogons.org/viewtopic.php?p=1236147)) |
| VGA-Monitor | IBM 8512 und 8513 im April 1987, 600 bis 750 $. ([comp.sys.ibm.ps2.hardware](https://groups.google.com/g/comp.sys.ibm.ps2.hardware/c/ag96mTnYyqo)) |
| Multisync | NEC, Oktober 1985; etwa 600 $ aus der Erinnerung eines Testers. ([VCFed](https://www.vcfed.org/forum/forum/collections-community/general-vintage-computer-discussions/22136-nec-multisync-color-monitor-jc-1401p3a-and-tandy-trs-80-model-2000)) |
| Heimcomputer-Chips | Der C64 kostete in der Herstellung rund 135 $. ([IEEE Spectrum](https://spectrum.ieee.org/commodore-64/particle-40)) |

## Ohne Beleg geschätzt

- Preis des 80486 (950 $), der Super-VGA-Karte und des Sound Blaster Pro
- Preise der frühen Laufwerke, von Composite- und RGB-Monitor, TV-Anschluss und 8086
- Aufteilung der C64-Kosten auf einzelne Chips
- Erscheinen von 4 MB Speicher als üblicher Ausstattung (1990)

## Bewusst vereinfacht

- Die Speicherknappheit von 1988 steckt nicht in den Teilepreisen, sondern im Teilemarkt (`src/lib/game/Supply.ts`).
- Leistungswerte sind Spielwerte. Sie ordnen die Teile, messen aber nichts.
