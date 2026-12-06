# Wave 5 design: one product on phone, tablet and desktop

Clickable prototypes that gate the implementation sprints of #780 (screen pruning and one phone/tablet/desktop UX). Design artifacts only: no product code. Nothing here is built until the owner approves it.

| Prototype | Gates | Folder | Status |
| --- | --- | --- | --- |
| P-8 New-year planner with writes | S4 (live by 2027-03-15) | [`prototypes/P-8-year-planner/`](prototypes/P-8-year-planner/README.md) | Round 2, for review |
| P-1 Home = Today, widened | S5 (D3, Q7, L-2) | [`prototypes/P-1-home-today/`](prototypes/P-1-home-today/README.md) | Round 2, for review |
| P-2 List board: Students, Payments and Staff | S5 (D4, L-5) | [`prototypes/P-2-list-board/`](prototypes/P-2-list-board/README.md) | Round 2, for review |
| P-3 Module overviews | S6 (L-1…L-4, D1, Q3) | [`prototypes/P-3-module-overviews/`](prototypes/P-3-module-overviews/README.md) | Round 2, for review |
| P-4 Navigation grammar and tablet breakpoint | S6 (D1, Q3, “New: tablet”, L-4) | [`prototypes/P-4-navigation/`](prototypes/P-4-navigation/README.md) | Round 2, for review |
| P-5 Roll call and marks | S6 (Q6, Q7, desktop roll call and marks entry) | [`prototypes/P-5-roll-call-and-marks/`](prototypes/P-5-roll-call-and-marks/README.md) | Round 2, for review |
| P-6 Schools overview | S6 (Q5, W3-I, HIG §11.7) | [`prototypes/P-6-schools-overview/`](prototypes/P-6-schools-overview/README.md) | Round 2, for review |

P-7 is not drawn: it waits for #768 (P10 portals).

## How every prototype is shown

- **Three frames per screen:** phone 375×812, tablet 820×1180, desktop 1280×800.
- **Desktop keeps what EdForge already has (round 2).** It uses the existing shell: the top bar (school switcher, breadcrumb, avatar) and the sidebar (Level 1 places; inside a module, “← Today”, Overview plus three places and the module's setup group). It also keeps the existing list pages: header line, pulse band with flags, pill toolbar (search pill, filter pills that turn gold while they filter, sort, view switch, Export), preset chips with counts, colour key, table with group rows, and a pager. Never one filter button on a big screen.
- **Tablet (768 px and up)** keeps the phone's glass dock. Its list pages are the desktop list pages with fewer columns; its other pages are the phone layout widened.
- **Phone (under 768 px)** keeps the round-1 design: large title, one summary line, search with a filter button and sheet, card rows, and “Show 25 more”.
- **Visible page title** on every frame, and the first data row above the fold at 1280×800 and 820×1180. Each prototype's README carries the measured y of the first row in every frame.
- **Tokens** are the approved round-1 phone tokens ([`../edforge-phone-experience.md`](../edforge-phone-experience.md) §3, the EdForge design system).
- **Sample data only:** invented names, schools, NPR amounts and Bikram Sambat dates (today in the boards: Sunday 21 Mangsir 2083).

## Where to review

- The private Design canvas linked in each README (comments go there).
- Or `index.html` in each folder: a self-contained clickable page with a Phone / Tablet / Desktop / All three switch.
- Or the PNG boards in each `boards/` folder.

## Sources

`prototypes/_build/` generates everything from one source per prototype (`p8.mjs`, `p1.mjs` … `p6.mjs`; `shared.mjs` holds the sample figures every prototype quotes, one figure per fact): the canvas artboards (`canvas/project/`), `index.html`, the boards and the fold measurements. `kit.mjs` holds the tokens, icons, dock, desktop shell and list primitives (band, pills, presets, key, table, pager) every prototype shares, so the same component looks the same on every board. `overviews.mjs` and `nav.mjs` hold the screens more than one prototype draws (module overviews, Classrooms, the account sheet, Student accounts).
