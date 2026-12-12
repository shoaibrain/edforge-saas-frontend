# EdForge MFE — agent session conventions

Agent instructions for this repo (the tenant-facing frontend — a **separate git
repository** nested inside the backend repo; see the backend's
`edforge/AGENTS.md` for the two-repo git hygiene rules).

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
edits before (backend AGENTS.md, "Route → component, never file-name →
component").

## Design source of truth

Read the incumbent contracts before changing UI. `PRODUCT.md` and `DESIGN.md`
are derived indexes, not permission to invent a replacement system. Canonical
rules live in `docs/design-system/` and `docs/design/`; where
`docs/design/edforge-phone-experience.md` explicitly supersedes older HIG
guidance, it wins. `docs/design/edforge-application-northstar.md` is the
application-wide brief; its seven decisions are approved, and §14 defines the
remaining epic-lock checks. Read `docs/design/metric-definition-inventory.md`
before changing a displayed metric or attendance state. Retired
landing/marketing surfaces and AdminWeb are outside the Impeccable integration
scope.

## UI change protocol (Impeccable)

1. Complete the route→component trace and read the applicable design contract.
2. When useful, resolve context with
   `npx --yes impeccable@4.13.9 context --target <file>`.
3. After UI edits, run `pnpm design:detect:changed`. Findings are evidence to
   inspect, not proof of poor quality or permission to redesign.
4. Preserve routes, DOM structure, behavior, intentional domain accents,
   density, portal typography, and signature icon motion. Accepted exceptions
   are rule/path/value-specific and reasoned in `.impeccable/config.json`.
5. For non-trivial presentation changes, capture rendered evidence with the
   environment, route, viewport, theme, authentication state, and observation
   recorded. Never describe local mock renders as production evidence.
6. Use public production only for read-only inspection. Seeded authenticated,
   empty, and error states belong in non-production previews; never inject
   failures or write data on production.
7. `bolder`, `colorize`, `delight`, `overdrive`, and detector `--fix --write`
   require explicit human design approval. OpenDesigner must not generate a
   replacement EdForge design system.

See `docs/design-system/impeccable-integration.md` for the baseline, CI
ratchet, and rendered-validation requirements.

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
PLAYWRIGHT_START_SERVER=1 pnpm test:e2e:smoke
```
