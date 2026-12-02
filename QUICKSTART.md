# EdForge frontend quick start

## Run locally

```bash
pnpm install
pnpm build:packages
cp apps/shell/.env.example apps/shell/.env.local   # set VITE_API_URL and the Cognito values
pnpm dev:shell
```

Open **http://localhost:3000**. There is one dev server: the academics,
people and finance areas load inside the shell as lazy route chunks.

## Check that it works

1. The sign-in page loads.
2. After signing in, open Academics, People and Finance from the sidebar. Each
   loads without a full page reload, and the Network tab shows a JS chunk
   for it from `/static/js/async/`.
3. `/api` requests go through the dev proxy to `VITE_API_URL`.

## Key files

| File | Purpose |
|------|---------|
| `apps/shell/rsbuild.config.ts` | The one build config, dev proxy |
| `apps/shell/src/lib/app-modules.ts` | Loads the feature areas |
| `apps/shell/src/router.tsx` | Route tree |
| `apps/*/src/bootstrap.tsx` | Each feature area's entry |
| `packages/ui/src/` | Shared components |

## Commands

| Command | Description |
|---------|-------------|
| `pnpm build:packages` | Build the shared packages |
| `pnpm dev:shell` | Run the app |
| `pnpm dev:mvp` | Run the app and watch the shared packages |
| `pnpm turbo typecheck --concurrency 1` | Type-check everything |
| `pnpm vitest run <paths>` | Run unit and component tests |
| `pnpm build:deploy` | Production build into `output/` |

More: [DEVELOPER.md](DEVELOPER.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
