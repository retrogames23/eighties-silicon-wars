# The living headquarters

The picture at the top of the company page, and the view behind it, show how far the company has come. It is a display only: nothing in it feeds back into the simulation.

## How many people work here

The player hires only key people. Everyone else is already paid for through unit costs, the running costs of assembly lines and the administration share of revenue (`ADMIN_SHARE`). `workforceOf` in `src/lib/game/Headquarters.ts` makes them visible:

> workforce = revenue of the last four quarters ÷ revenue per head + 15 people per assembly line, but never less than the founder and the hired team

Revenue per head starts at $200,000 in 1983 and rises by 3 percent a year. It is fitted to real manufacturers:

| Company | Revenue | Employees | Per head | The formula says |
|---|---|---|---|---|
| Compaq 1983 | $111M | about 600 at year end | $185,000 | 555 |
| Apple 1986 | $1.9B | about 5,500 | $345,000 | 8,700 |
| Dell 1990 | $546M | about 2,100 | $260,000 | 2,220 |

Apple sold at far higher margins than an IBM-compatible manufacturer, so the formula follows Compaq and Dell. `tests/headquarters.test.ts` holds it to these three.

Sources: [Compaq company history](https://www.fundinguniverse.com/company-histories/compaq-computer-corporation-history/), [Apple Computer, Inc.](https://www.encyclopedia.com/books/politics-and-business-magazines/apple-computer-inc), [Dell Computer Corp.](https://www.encyclopedia.com/books/politics-and-business-magazines/dell-computer-corp)

## Six sizes

| From | Stage | What you see |
|---|---|---|
| 1 | `garage` | The garage, alone |
| 2 | `workshop` | The garage with an office built on |
| 7 | `suite` | Rented rooms in an office park |
| 30 | `building` | A building of its own |
| 120 | `headquarters` | Open-plan office and more labs |
| 300 | `campus` | Three buildings with lawns and parking lots |

There is no skyscraper. Computer companies in Silicon Valley worked in low buildings on landscaped campuses ([SPUR on the history of the corporate campus](https://www.spur.org/publications/urbanist-article/2016-09-21/corporate-campus-local-history)).

Rooms show what the company owns: assembly halls for its own lines, a second warehouse for the distribution project, a software room, a chip design room and a clean room for the other major projects, and shelves filled according to unsold stock. From 1987 on, computers with a mouse and windows replace the text terminals. Nothing in the rooms existed only after the year it is shown in.

## Structure

| File | Task |
|---|---|
| `src/lib/game/Headquarters.ts` | Workforce, stage, rooms. Pure. |
| `src/components/headquarters/plan.ts` | Turns that into a scene: pictures, seats, paths, what hides whom. Pure. |
| `src/components/headquarters/cast.ts` | Gives the hired team seats that fit their role. |
| `src/components/headquarters/office.ts` | Loads pictures, moves people, draws the canvas. |
| `src/components/headquarters/LivingOffice.tsx` | The banner and the view to look around in. |
| `public/hq/` | The pictures. `daten.json` lists their sizes and positions. |

To add a room: render it, add it to `daten.json`, give it an entry in `ROOMS`, and decide in `wingsOf` when it appears. The tests check that every stage has all its pictures and loops and that every separate piece of furniture has a rule.

The canvas runs only while it is visible. Loops are loaded when someone needs them and dropped after nine seconds without use. With `prefers-reduced-motion` the picture stands still.

## Pictures

Rooms, furniture, posters and screens were modeled and rendered for this game with Blender. The people are based on [MakeHuman](https://static.makehumancommunity.org/about/license.html) core assets (CC0 since [2020](https://static.makehumancommunity.org/oldsite/faq/what_changed_regarding_the_license_in_2020.html)) with our own hair, fabrics, poses and movements. The glasses use a shape by punkduck, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), with changed material.
