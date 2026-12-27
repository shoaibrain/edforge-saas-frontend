# EdForge frontend developer guide

> **Architecture:** one Rsbuild (Rspack) single-page app; feature areas are lazy route chunks
> **Stack:** React, TanStack Router and Query, Tailwind, pnpm workspaces and Turborepo

For how the pieces fit at runtime and how the site is deployed, see
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Contents

1. [Overview](#overview)
2. [Quick start](#quick-start)
3. [Project structure](#project-structure)
4. [How feature areas load](#how-feature-areas-load)
5. [Development workflow](#development-workflow)
6. [Adding a page](#adding-a-page)
7. [Shared packages](#shared-packages)
8. [Authentication and authorization](#authentication-and-authorization)
9. [Troubleshooting](#troubleshooting)

---

## Overview

The shell (`apps/shell`) is the only app that builds. Academics, People and
Finance are workspace packages the shell imports with `React.lazy`, so they
ship as separate chunks of one site:

```
┌─────────────────────────────────────────────────────────────┐
│                     Shell (apps/shell)                      │
│     Auth • Tenant and school context • Layout • Router      │
│                            ↓ React.lazy                     │
│   ┌────────────┐     ┌────────────┐     ┌────────────┐      │
│   │ Academics  │     │   People   │     │  Finance   │      │
│   └────────────┘     └────────────┘     └────────────┘      │
└─────────────────────────────────────────────────────────────┘
```

There is one dev server (port 3000), one build and one copy of each library.
The apps used to be Module Federation remotes with their own servers and
`remoteEntry.js` files; that setup is gone (DR-051).

---

## Quick start

Prerequisites: Node.js 22.x and pnpm 10 or later (the root `package.json`
pins pnpm 10.33.0 through `packageManager`).

```bash
pnpm install
pnpm build:packages       # build the shared packages once
cp apps/shell/.env.example apps/shell/.env.local   # then set VITE_API_URL and the Cognito values
pnpm dev:shell            # http://localhost:3000
```

`pnpm dev:mvp` also runs the shared packages in watch mode, so package edits
rebuild without restarting. It uses more memory.

---

## Project structure

```
edforge-saas-frontend/
├── apps/
│   ├── shell/          # The app: entry, auth, layout, router, shell pages
│   │   ├── src/lib/app-modules.ts   # feature-area loaders
│   │   ├── src/router.tsx           # route tree
│   │   └── rsbuild.config.ts        # the one build config
│   ├── academics/      # Students, classes, attendance, exams (no build of its own)
│   ├── people/         # Staff, guardians, HR
│   └── finance/        # Fees, invoices, payments, accounts
├── packages/           # Shared libraries (ui, abac, auth, i18n, forms, theme, …)
├── e2e/                # Playwright tests
├── test-utils/         # Vitest setup, MSW handlers, config tests
├── scripts/            # Build and check scripts (build-deploy.sh, check-hig-ratchet, …)
├── vercel.json         # Production routes, headers and SPA fallback
└── turbo.json
```

---

## How feature areas load

Each area exports its entry from `package.json`:

```json
"exports": { "./module": { "types": "./module.d.ts", "default": "./src/bootstrap.tsx" } }
```

The shell maps names to those entries in `apps/shell/src/lib/app-modules.ts`
and mounts them on splat routes (`/academics/$`, `/people/$`, `/finance/$`) in
`apps/shell/src/router.tsx`. Inside, each area has its own TanStack router
(`apps/<area>/src/router.tsx`, built with `createRemoteRouter`).

Areas share state by importing the same packages. For example, each area's
`src/stores/app.store.ts` provides `useActiveSchoolId`, kept in step with the
shell through `@edforge/config/school-context-channel`. An area imports from
`packages/*`, never from another app.

**Finding the component behind a URL:** start at `apps/shell/src/router.tsx`.
If the path hits an area's splat route, continue in that area's `router.tsx`,
then follow the tab or step conditional until the component appears as a JSX
tag in its parent. A file whose name matches the page is not proof that it
renders there.

---

## Development workflow

```bash
pnpm dev:shell                     # the app on :3000
pnpm turbo typecheck --concurrency 1
pnpm turbo lint --concurrency 1
pnpm vitest run <paths>            # unit and component tests (vitest + MSW)
pnpm test:e2e:smoke                # Playwright smoke; see docs/testing/agent-e2e-guide.md
pnpm check:hig                     # design-rule ratchet
pnpm build:deploy                  # production build into output/
```

Run vitest from the repo root with explicit paths; the root config sets up the
test environment for every app.

---

## Adding a page

- **In an existing area:** add the route to that area's `src/router.tsx` and
  the page under its `src/`. Nothing in the shell changes, because the shell
  already hands the whole path prefix to the area.
- **In the shell:** add a `createRoute` in `apps/shell/src/router.tsx` under
  `protectedRoute` and add it to the route tree. A shell route with a more
  specific path (for example `/academics/setup/year`) wins over an area's
  splat route.
- **Sidebar:** entries live in `apps/shell/src/config/sidebar-modules.ts`.
- **Strings:** add keys to both `packages/i18n/src/locales/en/` and `ne/`.
  A test fails if the two drift or a file repeats a key.

A new feature area is rare. It needs a workspace package with the `./module`
export above, an entry in `LOADERS` in `app-modules.ts`, and a splat route.

---

## Shared packages

| Package | Purpose |
|---------|---------|
| `@edforge/ui` | Components (`Button`, `Card`, `Modal`, …) and phone primitives |
| `@edforge/abac` | Permission engine and hooks |
| `@edforge/auth` | Cognito sign-in through Amplify |
| `@edforge/i18n` | i18next setup and the `en` / `ne` locale files |
| `@edforge/forms` | react-hook-form fields |
| `@edforge/theme` | Tailwind base and design tokens |
| `@edforge/date-utils` | Bikram Sambat and date formatting |
| `@edforge/config` | Shared config, school-context channel, area router helper |

---

## Authentication and authorization

1. The shell signs users in through Cognito (`@edforge/auth`).
2. Auth state lives in `useAuthStore`; router guards in
   `apps/shell/src/router.tsx` enforce it.
3. Permissions come from `@edforge/abac`:

```tsx
import { usePermission } from '@edforge/abac'

const canAdmit = usePermission('create', 'students')
```

`ROLE_PERMISSIONS` (`packages/abac/src/permissions.ts`) is the static fallback.
The pairs the backend decides are loaded from `/users/me/permissions` and
mapped in `packages/abac/src/server-permissions.ts`.

---

## Troubleshooting

| Issue | Fix |
|-------|-----|
| Type errors from a package | `pnpm build:packages`; a package's `dist/` may be stale |
| `/api` calls fail in dev | Set `VITE_API_URL` in `apps/shell/.env.local` |
| Old chunk fails to load after a deploy | Expected once; `handleChunkLoadError` reloads the page |
| CSS missing | Import `@edforge/theme` styles from the app entry |
| Stale build | `pnpm turbo clean`, then `pnpm install` and `pnpm build:packages` |
