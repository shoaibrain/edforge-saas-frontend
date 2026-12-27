# EdForge MFE — agent session conventions

Loaded automatically by Claude Code sessions in this repo (the tenant-facing
frontend — a **separate git repository** nested inside the backend repo; see
the backend's `edforge/CLAUDE.md` for the two-repo git hygiene rules).

## Orientation

- Architecture, local dev, MFE patterns: [DEVELOPER.md](DEVELOPER.md),
  [QUICKSTART.md](QUICKSTART.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
- Monorepo: one Rsbuild SPA served by the shell (:3000), which lazy-imports
  academics, finance and people as workspace packages (`@edforge/<app>/module`);
  TanStack Router, pnpm + turbo.

## The route→component trace (do not skip)

A file whose name looks like the page you want is NOT evidence it renders at
that URL. Before any UI edit or test assertion: URL →
`apps/shell/src/router.tsx` → (module routes) the remote's
`apps/<mfe>/src/router.tsx` → tab/step conditional → confirm the component
appears as a JSX tag in its parent's render. This trap has shipped wrong-file
edits before (backend CLAUDE.md, "Route → component, never file-name →
component").

## Testing

- Unit/component: vitest + MSW (`test-utils/`); `pnpm test`.
- E2E + AI-agent testing (Playwright MCP, planner/generator/healer agents,
  role fixtures, mock layers): **read
  [docs/testing/agent-e2e-guide.md](docs/testing/agent-e2e-guide.md)** — it is
  the canonical reference for `e2e/`, `specs/`, and `.mcp.json`.
- Module coverage rollout order:
  [docs/testing/rollout-playbook.md](docs/testing/rollout-playbook.md).
- Never test against production or an operator tenant. Never commit
  `e2e/.auth/` or `e2e/.mcp-artifacts/`.
- Sandboxed agent environments: browsers are pre-installed —
  `PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium`, never
  `playwright install`.

## Gates before any PR

```bash
pnpm turbo typecheck && pnpm turbo lint && pnpm vitest run
pnpm lint:shared-types-pin   # every @aibrains/shared-types pin must be on npm
PLAYWRIGHT_START_SERVER=1 pnpm test:e2e:smoke
pnpm gate:design <screen id> ...  # any PR that changes a screen (--static when none does)
```

`pnpm gate:design` (scripts/design-gate/gate.mjs) is the design gate every
screen PR passes locally before it opens: token lint and the anti-slop rules on
every file the branch touches, the whole file (G-8: touching a file means
cleaning it, zero allowance), every manifest state and persona
of each named screen mapped in `scripts/design-parity/map.json`, screenshot
parity against the approved HTML on the review school (all devices, light and
dark: the structural score under calibration.json `structure.pass`, a failing
critical check, or a pixel score under `floor` fails) and the sweep. Its report and
capture pairs land in /tmp/design-gate.

`pnpm check:guardrails` holds the design lock: anti-slop copy (no "Coming
soon"/"Beta" tags, no "AI"), voice (no honorifics, no attendance "Roll", no
"we"/"our"), anti-slop styles (uppercase micro-labels, decorative gradients, colour
literals, stat tiles, a card inside a card, a second filled button, an icon
tile beside a heading, welcome banners),
one lucide-react version, no react-spring, no cross-app `src` imports, no
`=== 'NPL'` branches, and knip dead code (`pnpm check:dead` lists it). Each
count is ratcheted in `scripts/guardrails/baseline.json`: it fails when a count
rises; when one falls, run `pnpm check:guardrails --update` (only ever lowers)
and commit the baseline. A reviewed exception in source takes
`// guardrail-allow <rule-id>: <reason>` on or above the line.
