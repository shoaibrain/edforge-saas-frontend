# Wave 3 design handoff

Wave 3 finishes the Finance redesign with the two pages Wave 2 left: the Finance Overview and Fee structures. The approved canvas is exported here as static HTML, frozen at approval, with its plan in [specs/](specs/). Production is the source of truth for behaviour; where a board and the shipped page differ, the PR says why.

## How to view

The boards are plain HTML and CSS with no build step. Open [overview-fees/index.html](overview-fees/index.html) in a browser, or serve the folder:

```bash
npx serve docs/design/wave-3
```

Each board comes in Daylight (`Name.html`) and Dusk (`Name.dark.html`). The pages load Inter from Google Fonts; everything else is local.

| Module | Canvas | Plan |
| --- | --- | --- |
| Finance: Overview and Fee structures | [overview-fees/index.html](overview-fees/index.html) | [specs/overview-fees-implementation-plan.md](specs/overview-fees-implementation-plan.md) |

The figures, staff and children on the boards are made up for the Scoggins test tenant, as the canvas notes say.
