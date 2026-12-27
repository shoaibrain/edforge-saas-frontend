# EdForge Frontend

> Multi-tenant React frontend for EdForge EMIS.

## Quick start

Prerequisites: **Node.js 22.x** and **pnpm 10 or later**. The repository pins
pnpm 10.33.0 through the `packageManager` field in `package.json`.

```bash
pnpm install
pnpm build:packages
cp apps/shell/.env.example apps/shell/.env.local
# Set VITE_API_URL and the Cognito values in apps/shell/.env.local.
pnpm dev:shell
```

Open **http://localhost:3000**. One dev server serves the whole app; do not
commit `.env.local` or real tenant identifiers.

For a shorter checklist, see [QUICKSTART.md](./QUICKSTART.md). For development
workflows and troubleshooting, see [DEVELOPER.md](./DEVELOPER.md).

## Architecture

EdForge is **one Rsbuild (Rspack) single-page app**, not a set of independently
deployed micro-frontends. The shell lazy-loads Academics, People and Finance
as route chunks of the same site.

```
Browser
┌──────────────────────────────────────────────────────────────┐
│ Shell (apps/shell)                                            │
│ Auth • tenant and school context • layout • TanStack Router   │
│                                                              │
│ React.lazy route chunks                                      │
│ ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│ │ Academics    │  │ People       │  │ Finance      │          │
│ │ /academics/$ │  │ /people/$    │  │ /finance/$   │          │
│ └──────────────┘  └──────────────┘  └──────────────┘          │
│                                                              │
│ Shared workspace packages (packages/*)                        │
└──────────────────────────────────────────────────────────────┘
```

The shell is the only application build. There is no Module Federation
runtime, no per-area dev server and no `remoteEntry.js`. See
[docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) for routing, runtime composition,
deployment and environment variables.

## Project structure

```
edforge-saas-frontend/
├── apps/
│   ├── shell/          # Application entry, auth, layout, router and shell pages
│   ├── academics/      # Academics feature area; lazy route chunk
│   ├── people/         # People feature area; lazy route chunk
│   └── finance/        # Finance feature area; lazy route chunk
├── packages/           # Shared libraries: ui, abac, auth, config, i18n, theme and more
├── e2e/                # Playwright tests
├── test-utils/         # Vitest setup, MSW handlers and configuration tests
├── scripts/            # Build and verification scripts
├── docs/               # Architecture, design-system and testing guides
├── vercel.json         # Production routes, headers and SPA fallback
└── turbo.json          # Turborepo task configuration
```

## How feature areas load

`apps/shell/src/router.tsx` mounts each feature area on a splat route.
`apps/shell/src/lib/app-modules.ts` imports its workspace `./module` entry with
`React.lazy`, and `apps/<area>/src/router.tsx` defines the routes inside that
area. The feature areas share React, TanStack libraries, authentication and
other workspace dependencies with the shell.

When finding the component behind a URL, follow the shell route first, then
the feature-area router and finally the rendered component. A matching
filename alone does not prove that a component is used.

## Workspace commands

These commands are defined in the root `package.json` and run from the
repository root.

| Command               | Purpose                                                    |
| --------------------- | ---------------------------------------------------------- |
| `pnpm dev:shell`      | Start the app on port 3000                                 |
| `pnpm dev:mvp`        | Start the app and shared-package watch tasks               |
| `pnpm build:packages` | Build the shared packages                                  |
| `pnpm build`          | Run build tasks across the workspace                       |
| `pnpm build:deploy`   | Build the production site into `output/`                   |
| `pnpm typecheck`      | Type-check workspace projects                              |
| `pnpm lint`           | Lint workspace projects                                    |
| `pnpm test`           | Run the Vitest suite                                       |
| `pnpm clean`          | Remove dependencies, the lockfile, build output and caches |

## License

Proprietary - EdForge Inc.
