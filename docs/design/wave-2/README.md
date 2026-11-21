# Wave 2 design handoff

Wave 2 takes the Wave 1 design language ([../wave-1/README.md](../wave-1/README.md), on PR 573) to the rest of the product, one module at a time. Each approved canvas is exported here as static HTML, frozen at approval, with its plan in [specs/](specs/). Production is the source of truth for behaviour; where a board and the shipped page differ, a later owner comment or a preview fix changed it, and the PR says why.

## How to view

The boards are plain HTML and CSS with no build step. Open a module's `index.html` (for example `docs/design/wave-2/finance/index.html`) in a browser, or serve the folder:

```bash
npx serve docs/design/wave-2
```

Each board comes in Daylight (`Name.html`) and Dusk (`Name.dark.html`). The pages load Inter from Google Fonts; everything else is local.

| Module | Canvas | Plan |
| --- | --- | --- |
| Finance: Invoices, Payments, Bill students, Take a payment | [finance/index.html](finance/index.html) | [specs/finance-four-screens-implementation-plan.md](specs/finance-four-screens-implementation-plan.md) |
| Finance: Agreements and Student accounts | [agreements/index.html](agreements/index.html) | [specs/agreements-accounts-implementation-plan.md](specs/agreements-accounts-implementation-plan.md) |

The figures and names on the boards come from the Scoggins test tenant, as the canvas notes say.
