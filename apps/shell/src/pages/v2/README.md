# v2 place pages

One folder per design place, named by its id in the design's `places/places.json`
(`today`, `calendar`, `messages`, ...):

- `<place>/index.tsx` default-exports the page. It is loaded only when it is shown.
- `<place>/roles.ts` exports `roles: V2Role[]` (from `config/nav-v2`), the design roles
  the page is built for. It is read at start, so the shell knows without loading the page.

With `v2Frame` on and the signed-in role listed, the shell renders the page at the place's
route in place of today's page, and the dock, sidebar and links open it there. Any other
role keeps today's page. Today (`/home`) and Calendar are wired already. A place
with no route on uat yet (Messages) needs one line in `router.tsx`, with its literal path and
`placePage(place, NotFound)`, once the place is locked for the design gate: ask the dock lane.

A page calls `useFramePage()` (`@edforge/config/dock-place`) for the frame's margins.

A v2 page makes its own access checks. The route's guards still run, but any check today's
page made inside its own component (a permission, a feature switch, a role) is gone once the
v2 page takes its place, so the v2 page shows the design's no-access state itself.

Links: `placeHref(target, role, params?)` from `config/nav-v2` turns a design link
(`place`, `place/view`, `#anchor`) into a URL on uat, or null when nothing there opens it.
A place's first view is its route; any other view rides as `?view=<id>`, which the v2 page
reads, so a link to it resolves only where the role's v2 page is shown.
