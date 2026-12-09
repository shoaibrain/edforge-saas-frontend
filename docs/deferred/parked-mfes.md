# Parked & removed prototype MFEs

This records the prototype micro-frontends that are **not part of the V1 ship**
and how to revive them. Done as part of the Epic F design-system migration: we
deliberately did **not** apply the `@edforge/ui` migration / `--v2-*` retirement
to dead code — that work must be (re)applied when/if these are revived.

## Removed (deleted from the tree)

`special-programs`, `edfi`, and `messages` were standalone prototype apps left
over from the initial build. They were **orphaned** — not registered as Module
Federation remotes in the shell, and not referenced by the shell's nav or
router — so the running platform never loaded them. They were deleted rather
than commented out (git history is the archive; dead in-tree dirs rot and carry
debt).

| App | Package | Status |
|-----|---------|--------|
| `apps/special-programs` | `@edforge/special-programs` | removed |
| `apps/edfi` | `@edforge/edfi` | removed |
| `apps/messages` | `@edforge/messages` | removed |

> Note: `types/packages/edfi-ts-models` (`@edforge/edfi-ts-models`), the generated
> Ed-Fi TS models, was unrelated to the removed `apps/edfi` MFE. Nothing imported it,
> so it was removed separately in 2026-12.

### Recovery anchor

The exact pre-removal state is preserved on the durable branch
**`archive/prototype-mfes-2026-06-09`** (commit `0e41b39`).

Revive a single app:

```bash
git checkout archive/prototype-mfes-2026-06-09 -- apps/edfi
# then re-wire: add the remote to apps/shell/rsbuild.config.ts,
# the lazy import + route to apps/shell/src/router.tsx, and the
# nav entry to apps/shell/src/config/sidebar-modules.ts
```

**On revival, apply the design-system migration** before shipping: native
`<select>`/`<input>` → `@edforge/ui` primitives, hand-rolled chips →
`StatusBadge`, retire any `var(--v2-*)` to semantic tokens, and fix any
malformed `]0` invisible-button classes (the patterns established across the
academics and finance MFEs).

## Analytics (removed in V1 close-out S2-05, decision D5)

`apps/analytics` (`@edforge/analytics`) was parked behind a "coming soon"
placeholder because its adoption dashboard failed with a backend 403. Epic
#783 decision D5 deletes it: the app, its sidebar module and the placeholder
route are gone, and any `/analytics/*` URL redirects to Today (`/home`)
through the shell's legacy table (`apps/shell/src/router/legacy-redirects.ts`).
`@vercel/analytics` and the landing-page telemetry are unrelated and stay.

The last tree with the app is the parent of the S2-05 commit (`3fb8833` on
`feat/780-v1-ui-closeout`). To revive it:

```bash
git checkout 3fb8833 -- apps/analytics
```

then re-register the remote and route in the shell, restore the sidebar
module, remove the `/analytics/$` legacy entry, and apply the design-system
migration (see the revival note above) before shipping.
