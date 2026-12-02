# EdForge frontend architecture

> The tenant-facing web app for EdForge EMIS.

## System overview

EdForge's frontend is **one single-page app** built with Rsbuild (Rspack). The
shell app is the only build. Academics, People and Finance are workspace
packages that the shell imports as lazy route chunks, so the browser loads one
`index.html`, one runtime and one copy of each library.

```
Browser
┌──────────────────────────────────────────────────────────────────┐
│                         Shell (apps/shell)                        │
│  Auth (Cognito) • Tenant context • Layout • TanStack Router       │
│                     ⬇ React.lazy route chunks                     │
│   ┌────────────┐   ┌────────────┐   ┌────────────┐                │
│   │ Academics  │   │   People   │   │  Finance   │                │
│   │ /academics │   │  /people   │   │  /finance  │                │
│   └────────────┘   └────────────┘   └────────────┘                │
└──────────────────────────────────────────────────────────────────┘
                    Shared packages (packages/*)
```

The apps used to be Module Federation remotes, each with its own dev server,
build and `remoteEntry.js`. They were collapsed into this single build
(DR-051): there are no remotes, no `/remotes/*` paths and no federation
runtime.

## Monorepo structure

- `apps/shell` — the app: entry, auth, layout, router, shell pages
- `apps/academics`, `apps/people`, `apps/finance` — feature areas, each a
  workspace package with no build of its own
- `apps/analytics` — parked; `/analytics/*` shows an "unavailable" page
- `packages/` — shared libraries (`ui`, `abac`, `auth`, `i18n`, `forms`,
  `theme`, `types`, `date-utils`, `api-client`, …)

## How a feature area is loaded

Each feature area's `package.json` exports one entry:

```json
"exports": { "./module": { "types": "./module.d.ts", "default": "./src/bootstrap.tsx" } }
```

`apps/shell/src/lib/app-modules.ts` maps names to those entries:

```ts
const LOADERS = {
  academics: () => import('@edforge/academics/module'),
  people: () => import('@edforge/people/module'),
  finance: () => import('@edforge/finance/module'),
}
```

`apps/shell/src/router.tsx` wraps each loader in `React.lazy`, with one retry
and the stale-chunk reload in `handleChunkLoadError`, and mounts it on a splat
route: `/academics/$`, `/people/$`, `/finance/$`. Rspack emits each area as its
own chunk, so someone who never opens Finance never downloads it.
`AppShell` calls `preloadAppModules` to warm the chunks when the browser is
idle, except on a phone or a slow or data-saver connection.

Inside its chunk, each area keeps its own TanStack router (`createRemoteRouter`
in `apps/<area>/src/router.tsx`), rendered under the shell's splat route.

## Runtime composition

1. **Shell bootstraps** the app and initializes Cognito through `@edforge/auth`
   (`apps/shell/src/main.tsx`).
2. **ShellProvider** loads the user, tenant and school context and provides
   ABAC context to every area (`apps/shell/src/lib/shell-context.tsx`).
3. **Routing** uses TanStack Router; shell routes guard auth, and the splat
   routes lazy-load the feature areas.
4. **Feature areas** share state and auth with the shell by importing the same
   packages. pnpm resolves one version of each, so there is one React, one
   query client and one auth store.

## Multi-tenancy

The shell owns tenant state and passes it down through `ShellProvider`:

- Tenant and school data come from `tenantService`
  (`apps/shell/src/services/tenant.service.ts`).
- The active school is held in shell state and read by every area.

## Authentication and authorization

- Auth is initialized in the shell with `@edforge/auth` (Cognito through
  Amplify).
- Auth state lives in `useAuthStore` and is enforced by the router guards in
  `apps/shell/src/router.tsx`.
- Permission checks use `@edforge/abac`. `ROLE_PERMISSIONS` is the static
  fallback; the pairs the backend decides come from `/users/me/permissions`
  (`packages/abac/src/server-permissions.ts`).

## API access

In development the shell's Rsbuild dev server proxies `/api` to
`VITE_API_URL` and serves `/avatar/*` through `api/_avatar.mjs`
(`apps/shell/rsbuild.config.ts`). In production Vercel routes do the same
(below).

## Key files

- `apps/shell/rsbuild.config.ts` — the one build config
- `apps/shell/src/lib/app-modules.ts` — feature-area loaders and idle preload
- `apps/shell/src/router.tsx` — route tree and lazy area routes
- `apps/shell/src/lib/shell-context.tsx` — shell context and ABAC
- `apps/<area>/src/bootstrap.tsx` — each area's entry
- `scripts/build-deploy.sh` — the deploy build
- `vercel.json` — headers, proxies and SPA fallback

## Deployment

### Build

```bash
pnpm build:deploy         # runs scripts/build-deploy.sh

# Local check of the output
npx serve output -s -l 5000
```

`scripts/build-deploy.sh` runs
`pnpm turbo build --concurrency=1 --filter=@edforge/shell...` (the shell and
the packages it depends on), copies `apps/shell/dist/` to `output/`, and fails
if `index.html` is missing or any Module Federation output (`remoteEntry.js`,
`remotes/`) appears.

```
output/
├── index.html        (SPA entry)
└── static/           (content-hashed JS, CSS, fonts, images)
```

### Vercel

One Vercel project (`vercel.json` at the repo root):

- **Build command:** `bash scripts/build-deploy.sh`
- **Output directory:** `output/`
- **Routes, in order:**
  1. `/static/*` gets `Cache-Control: public, max-age=31536000, immutable`
     (filenames are content-hashed).
  2. Every path except `/avatar/*` and `/api/*` gets the Content-Security-Policy.
  3. `/avatar/*` goes to the `api/avatar` function.
  4. `/api/*` is proxied to `${API_BASE_URL}`.
  5. The filesystem serves real files.
  6. Anything else falls back to `/index.html` (SPA routing).

`test-utils/api/vercel-routes.test.ts` checks this order and the headers.

### Environment variables (Vercel dashboard)

| Variable | Purpose |
|---|---|
| `VITE_API_URL` | API base used by the app (required for production builds) |
| `API_BASE_URL` | Target of the `/api/*` proxy route |
| `VITE_COGNITO_REGION` | Cognito region |
| `VITE_COGNITO_USER_POOL_ID` | Cognito user pool ID |
| `VITE_COGNITO_CLIENT_ID` | Cognito app client ID |
| `VITE_COGNITO_DOMAIN` | Cognito domain |
| `VITE_REDIRECT_SIGN_IN` | Must match a Cognito allowed callback URL |
| `VITE_REDIRECT_SIGN_OUT` | Must match a Cognito allowed sign-out URL |

### AWS dependencies

- **Cognito:** add the Vercel domain to the app client's allowed callback and
  sign-out URLs.
- **API Gateway:** add the Vercel domain to the CORS allowed origins.

## Notes and conventions

- Feature areas mount on splat routes (`/academics/$`, `/finance/$`) so they
  can route internally.
- A feature area imports from `packages/*`, never from another app.
- pnpm's lockfile keeps one version of each library; there is no "shared
  singletons" list to maintain.
