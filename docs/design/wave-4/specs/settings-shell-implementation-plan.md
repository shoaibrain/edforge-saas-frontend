# Settings and Shell: implementation plan

> **On hold, 27 Nov 2026.** The proposal at [settings-shell-proposal.md](settings-shell-proposal.md) revises this plan (18 tickets, 3 releases, more backend items). This plan is updated to match once the proposal is approved; don't build from it before then.

Approved by the owner on 27 Nov 2026, with decisions D1 to D6 as proposed. Fourteen frontend tickets, SS0 to SS13, bring Settings and the shell to the approved canvas (rev 3.1, 11 boards, sources in [../settings-shell/](../settings-shell/)) on top of what already ships.

- **In scope:**
  - **Shell:** avatar menu, school switcher, Settings sidebar.
  - **You:** Your profile, Preferences, Sign-in & security.
  - **Organization:** Workspace, Organization, a school's profile, Branding.
  - **People:** Users & access, Roles & permissions, Activity.
- **Out of scope:**
  - The content of a school's other tabs (school year setup, attendance, rooms and departments, grade levels). They move into the new frame unchanged.
  - Finance's fee structures and payment gateways.
  - Phone layouts, which have their own sprint.
- **Done means:**
  - Every Settings route renders the board's layout in light and dark, with copy in English and Nepali.
  - No raw ID, enum value or English-only date appears on screen.
  - Old routes redirect and the unused Settings files are deleted.
  - The owner has walked every page on the tracking PR's preview.

## How it is delivered (overnight run)

1. **Tracking branch.** `epic/settings-shell` holds the work; it has the only PR to `main` and gives the Vercel preview. The owner merges it. Never merge anything into `main`.
2. **One ticket at a time, in order SS0 → SS13.**
   - Branch `settings/ssN-<slug>` from the tracking branch's current tip.
   - Open a PR whose base is `epic/settings-shell`.
   - When the gates, the review and the UI tests below pass, merge it into the tracking branch with a merge commit. Then start the next ticket from the new tip.
   - Never base a ticket on another ticket branch.
3. **Gates before each merge:**
   - typecheck, lint and vitest for every touched package
   - `pnpm build:deploy` (`scripts/build-deploy.sh`), the build Vercel runs
4. **Independent review** for every ticket, by a fresh subagent that is given the diff and the board, not your conclusions.
   - It covers quality, security (XSS, CSV injection, permission checks client-side, secrets, PII in logs), scalability (N+1 calls, list sizes, re-renders) and maintainability (reuse of `@edforge/ui`, no duplicated parts, tests).
   - Fix every real finding. Put the review summary and what you fixed in the PR body.
5. **UI tests with seeded data.**
   - Follow [docs/testing/agent-e2e-guide.md](../../../testing/agent-e2e-guide.md): seeded role sessions plus `mockShellApi` and page-level `page.route` mocks, never a real backend.
   - For each page changed: a Playwright spec in `e2e/tests/shell/settings/` that loads the page as an organization admin (and as a principal where the page shows to them), exercises its controls, and asserts the writes it sends (`captured.writes`).
   - Each spec takes `toHaveScreenshot` baselines in light and dark, and one in Nepali. Commit the baselines so reviewers see the images in the PR. Use `strictApi: true` once a page's mocks are complete.
6. **Route first.** Before editing, trace URL → `apps/shell/src/router.tsx` → page → tab → component. Name the rendered component in the PR.
7. **Backend gaps.**
   - Where an endpoint is not live (the BA items below), call a stub kept in one module, `apps/shell/src/lib/settings/pending-backend.ts`. It logs to the console and shows a "Waiting on the backend" toast.
   - List every stub in the PR body.
8. **Flags.** The Notifications card in Preferences ships behind a flag that is off (D4).
9. **Copy.**
   - Every new string goes into `packages/i18n/src/locales/en/` and `ne/`, under a per-page namespace (`settings.<page>.*`).
   - No archetype terms such as IEMIS in generic UI.
   - No code comments unless the why is non-obvious.
10. **PR body:** what changed, the component that renders, stubs, the screenshots (baseline paths), the review summary, and checks run.
11. **At the end:**
    - Update the tracking PR body with a ticket checklist that links each ticket PR, a list of every stub, and a morning walk script (URL, persona, what to look for).
    - Leave the tracking PR as a draft for the owner.

## Order

SS0 then SS1 first, since every page uses their parts and their sidebar names. Then You (SS2 to SS5), Organization (SS6 to SS9; SS8 after SS7) and People (SS10 to SS12). SS13 is last.

## Design rules (rev 3, apply to every page)

- **One module hue, teal**, in fixed places only: the active nav pill, the selected chip or card, links, the primary button. Settings is teal, decided by the owner on 22 Nov. The old "Settings is neutral ink" rule is replaced.
- **Crayons only for data and states, always with words:** gold needs attention, red is danger, blue is information, teal is done.
- **Tiles only on top-right actions** (Invite person, Export), as on Payments and Agreements.
- **No page title.** The breadcrumb names the page and one lead line says what it is for.
- **Overviews use the pulse band** (`PulseBand` from `@edforge/ui`): paper, three sections, dot label, big number, bar, caption, "Open …" link.
- **Settings pages use one card of rows**: label and caption left, control right, with a rail only where a live example helps.
- **Controls:** 40px outline inputs and selects, segmented toggles, outline chips with counts. Inter 400/600/700. Radii 8, 12, 16.
- **One language picker everywhere:** native name first, English and Nepali only.
- **Values on screen:**
  - dates in the workspace calendar (BS with AD when set)
  - names, never IDs
  - roles in words: Organization admin and Standard user, never TenantAdmin or TenantUser

## Tickets

Paths are under `apps/shell/src/` unless they start with `packages/` or `e2e/`.

| Ticket | Pages and URL | Board | Depends on | Backend |
| --- | --- | --- | --- | --- |
| SS0 | Settings parts and the teal hue | all | – | – |
| SS1 | Sidebar, avatar menu, school switcher | Main | SS0 | #1540 |
| SS2 | Settings home, `/settings` | Main | SS0, SS1 | – |
| SS3 | Your profile, `/settings/account` | Profile | SS0 | BA1, BA4, BA5 |
| SS4 | Preferences, `/settings/preferences` | Preferences | SS0 | #1540, BA6 |
| SS5 | Sign-in & security, `/settings/security` | Security | SS0 | #1546, BA1, BA2 |
| SS6 | Workspace, `/settings/workspace` | Workspace | SS0 | BA3 |
| SS7 | Organization, `/settings/organization` | Organization | SS0 | – |
| SS8 | A school's profile, `/settings/organization/schools/$schoolId` | School | SS7 | – |
| SS9 | Branding, `/settings/branding` | Branding | SS0 | – |
| SS10 | Users & access, `/settings/access` | Access | SS0 | BA1, BA2 |
| SS11 | Roles & permissions, `/settings/roles` | Roles | SS0 | – |
| SS12 | Activity, `/settings/audit` | Activity | SS0 | – |
| SS13 | Redirects and clean-up | – | all | – |

### SS0 · Settings parts and the teal hue
- **Builds** the parts every page uses, in `components/settings/`:
  - the page frame: the breadcrumb names the page, one lead line, no heading tile
  - a setting row (label and caption left, control right; a stacked variant) and a card with eyebrow sections and a footer
  - a locked value with its lock icon and reason, and a split layout of card plus sticky rail
  - a receipt preview shared by Workspace and Branding, and an on/off switch if `@edforge/ui` has none
  - a language picker built on the unused `LanguageSwitcher` in `@edforge/ui`: native name first, English and Nepali only
- **Reuses** from `@edforge/ui`: `PulseBand`/`PulseSection`/`StackBar`/`Flag` (`packages/ui/src/components/page-kit/Pulse.tsx`), `QuickLookPanel`, `SegmentedControl`, `PillSelect`, `SelectionContextBar`, `InlineAlert`, `EmptyState`, `Modal`, `ActivityTimeline`. `UnsavedChangesBar` in `components/settings/SettingsShared.tsx` stays the save bar.
- **Teal for Settings:**
  - `--area-settings*` in `packages/theme/src/base.css` point at `--crayon-teal*`, as `--area-home*` do
  - `MODULE_HUE.settings` in `components/layout/Sidebar.tsx` (slate today; its comment is wrong)
  - `ICON_ACCENT.settings` in `packages/ui/src/components/motion/signatures.ts`
- **Checks:** a test per part. No page changes beyond the hue.

### SS1 · Shell: sidebar, avatar menu, school switcher
- **Sidebar** (`config/sidebar-modules.ts`): groups You, This school and Organization, with the D2 names (Your profile, Preferences, Sign-in & security; School profile, Branding; Workspace, Organization, Users & access, Roles & permissions, Activity). Auth Debug stays dev-only. Keep the i18n coverage test green.
- **Avatar menu** (`components/layout/Header.tsx`, UserMenu):
  - the role in words
  - the language picker saves to `PATCH /users/:id/preferences` as well as the device (localStorage `edforge-language` and `i18n.changeLanguage`). It uses the stub until edforge#1540 is deployed.
  - Your profile opens `/settings/account` and Settings opens `/settings`; today both open `/settings?tab=account`
- **School switcher** (`components/layout/SchoolSwitcher.tsx`):
  - each row adds the school year state ("Year 2082/83 open", "No school year yet") next to the code
  - Manage schools, linking to `/settings/organization`, joins Create New School
  - the copy is translated; it is hardcoded English today
- **Tests:** the first ones for UserMenu and SchoolSwitcher; none exist.
- **E2E:** Home, Students and Finance load with the new header.

### SS2 · Settings home
- **`pages/SettingsPage.tsx` overview, for organization admins:** a pulse band with three sections.
  - People: the account bar (active, invited, expired, disabled) from `GET /users`
  - Schools: year state from `GET /schools`
  - To check: expired invitations, schools without a district, and your own two-step if it is off
- **Others** see a two-step strip only when theirs is off.
- **Link rows** grouped as You, This school and Organization, filtered by the sidebar's permission checks. Fee structures and Payment gateways open `/finance/configuration/*`.
- **E2E:** organization admin, principal, and a teacher who is also a parent.

### SS3 · Your profile
- **`pages/settings/account.tsx`:**
  - a card for name, contact and address
  - a rail: how others see you, your roles, last sign-in, and the two-step state linking to Security
- **Address by archetype:**
  - PABSON shows Province, District, Municipality, Ward and Street or tole. Until BA4, map Province → `state`, Municipality → `city`, Street or tole → `street`, and Ward and District into `street2` as "Ward N, District" (D6).
  - GENERIC keeps street, city, state, postal code and country.
- **The user ID** is no longer on screen; a "Copy account ID for support" link replaces it. Dates follow the workspace calendar. The phone placeholder follows the country.
- **Change photo** calls the stub until BA5.

### SS4 · Preferences
- **`pages/settings/preferences.tsx`:** rows for Appearance (Light, Dark, This device), Language, Date order, Clock and Start in.
  - Each change saves at once with `PATCH /users/:id/preferences`. Today only theme, default school and notifications are sent.
  - The default school applied at sign-in comes from `GET /users/me` (`defaultSchoolId`); keep the two in step.
- **Make the choices count:** `hooks/useResolvedSettings.ts` reads the user's date order and clock first, then the workspace, then `SYSTEM_DEFAULTS`. Today nothing reads the user's.
- **Notifications card:** email digest, text messages and topics, with sign-in alerts always on. It sits behind a flag, off (D4).
- **Copy and tests:**
  - translate the page; it is hardcoded English today
  - add the missing route-shape test for `/users/:id/preferences` in `services/__tests__/`
  - the language row uses the stub until #1540

### SS5 · Sign-in & security
- **`pages/settings/security.tsx`:** one page replaces the overview card and the three tabs.
  - a gold strip while two-step is off
  - How you sign in: password and two-step
  - Where you're signed in: device and last active, Sign out, Sign out everywhere else (confirmations kept)
  - Recent sign-ins: 5 rows with failures and their reason, and Show more on the existing cursor
- **Two-step setup (`TwoStepSetupModal`):**
  - an intro step before the QR (the owner asked that the QR not show by default)
  - a lost-phone note: an organization admin can turn it off for you
  - the Amplify TOTP calls stay as they are
- **Password row:** shows the set date from #1546; "never changed" goes.
- **Two-step state:** read from Cognito (`fetchMFAPreference`) until BA1 keeps `mfaEnabled` in step.
- **Tests:** `security-two-step` and `security-sessions-tab` updated; `security-post-mvp.tsx` is no longer imported.

### SS6 · Workspace
- **`pages/settings/workspace.tsx`:** one card in two sections.
  - Locked since the first school year opened: currency, time zone, calendar and week, each with its lock and reason.
  - You can change: language (English and Nepali only; today it lists nine), date order, clock, second calendar and number grouping.
- **Rail:** the organization's name, governing body, country and start date (the tier stays off screen), then the receipt preview.
- **Lock notice:**
  - one line from `isLocked` and `lockHolders` (`schoolName`, `yearName`, `activatedAt`), replacing the "How locking works" footer
  - holders whose name is only an ID are hidden
  - the lock never lifts on its own: the copy says to contact EdForge support to change locked fields
- **Copy fix:** "Schools can override these defaults" goes; they cannot.
- **Keeps:** `useFieldLockState`, the per-field lock toasts and their tests. The save bar reads "Save for all N schools".

### SS7 · Organization
- **`pages/settings/organization.tsx`:** one page instead of the Hierarchy, Networks and Details tabs.
  - a context line with + District and New school
  - a gold strip when schools have no district, with a Show them filter
  - schools grouped by district: code, school year, status, and a link to the school
- **Rail:** an education authority card (name, reporting ID, website, Edit) and a Groups card (today's Networks) with its empty state.
- **Names by archetype,** from one label map in `lib/settings/org-labels.ts`: PABSON reads Education authority and District; GENERIC keeps the Ed-Fi wording. Service centers show only when one exists.
- **Keeps:** the `/education-organizations/*` calls, the detail routes and delete with type-to-confirm.
- **Tests:** the label map.

### SS8 · A school's profile
- **`pages/settings/school-detail.tsx` header:**
  - a context line: monogram, name, code, status, school year
  - Change status, for organization admins only
  - underline tabs on `?tab=`, renamed: Profile (`config`), School year (`academic-setup`), Attendance, Rooms and departments (`structure`), Grade levels and Activity (`audit-log`)
- **Profile tab (`tabs/ConfigurationTab.tsx`):** card plus rail with identity, location and contact, and school day. One save bar replaces the per-section Save buttons.
- **Rail when setting up:** a checklist from `GET /schools/:id/activation-requirements` and Activate school. Activate gains the client-side role check it lacks today.
- **Rail when active:** this school now, and a Careful card holding today's Reset Calendar, renamed Rebuild, with its typed confirmation kept.
- **Other tabs:** content unchanged. `ConfigurationTab` and `AttendancePolicyTab` get translated copy.
- **Tests:** existing tab tests stay green.

### SS9 · Branding
- **`pages/settings/branding.tsx`:** edit in place with the save bar, replacing the view-then-Edit swap.
  - sections: identity, contact on documents, colours (swatches plus a custom value), logo and signature
  - uploads keep `POST /schools/:id/branding/assets/upload-url`
- **Rail:** the receipt preview, updating as you type.
- **Keeps:** the permission gate. People without `configure branding` see the page read-only.
- **Tests:** `branding-page-permission-gate` stays green.

### SS10 · Users & access
Rebuilt on 22 to 24 Nov, so this ticket only aligns it.
- **`pages/settings/people.tsx`:** `PulseBand` replaces the five `StatBand` tiles.
  - People, with the account bar
  - Signed in, last 30 days
  - To check, with "Send N new invitations"
  - Filters, List and Cards, the bulk bar and the invite dialog stay.
- **Copy:**
  - Organization admin and Standard user
  - states read Active, Invited, Invite expired, Disabled
  - the line under a state comes from the last sign-in, so an active account that never signed in no longer reads "Signed in"
- **Drawer (`components/users-access/PersonDrawer.tsx`), in this order:**
  - Organization role, with Change and a confirmation
  - School roles: Change, End, Add
  - Signed in on, with Sign out everywhere
  - History
  - Resend, Disable, Delete, with a footnote for each state
- **Tests:** the four `users-access-*` tests updated.

### SS11 · Roles & permissions
- **Route:** `pages/settings/rbac-security.tsx` moves to `/settings/roles`, and `/settings/security-policies?tab=roles` redirects there.
- **Page:**
  - role chips for the 9 school roles, and one card with the role's description
  - "Held by N people", counted from the users list, links to Users & access filtered by that role
  - the matrix grouped by area: View, Create, Edit, Delete, Manage, Export, plus an Also column for named extras
  - a legend: allowed, not allowed, blank where an action doesn't apply
  - Compare with another role, showing "+ only X" and "− only Y", plus Only differences
  - the coverage % goes
- **Assignments tab:** removed. `?tab=assignments` redirects to `/settings/access` (D1); Add a school role in the drawer covers its Assign User dialog.
- **Labels:** resource names come from a map, IEMIS reads Government reporting (D3), and the hardcoded headings are translated.
- **Tests:** `rbac-role-matrix` updated.

### SS12 · Activity
- **`pages/settings/audit.tsx`** is named Activity; the URL stays.
  - Segmented: People and access, or Academics. Today's filters stay.
  - Entries are grouped by day, each with a dot for its kind, "for X · by Y", one from → to line and a note.
  - Times follow the workspace format.
- **Plain values:**
  - `before` and `after` go through `fromServer`, so TenantUser reads Standard user
  - `formatAuditValue` in `lib/audit-changes.ts` also maps capitalised values such as Pending and Inactive
- **Tests:** `audit-changes` and `audit-trail-page` gain those cases.

### SS13 · Redirects and clean-up
- **Redirects:**
  - `/settings?tab=*` goes to its page
  - `/settings/security-policies` goes to `/settings/roles` or `/settings/access`
- **Delete the unrouted pages** in `pages/settings/`:
  - `notifications`, `billing`, `danger`, `integrations`, `payment-gateways`
  - `fee-structures`, `school-configuration`, `school-departments`, `school-academic-years`, `edfi-export-preview`
  - `security-post-mvp.tsx`, once nothing imports it
  - `StatBand` if nothing else uses it, and any locale keys nothing uses any more
- **E2E:** update `e2e/tests/shell/settings-navigation.spec.ts` and `rbac-sidebar.spec.ts` for the new names and routes.

## Backend asks

Filed for the Platform Core agent. The frontend ships without them, using a stub or a reduced line.

| # | Ask | Tickets |
| --- | --- | --- |
| edforge#1540 | Alias `language` in the preferences update (saving it returns 500 today) | SS1, SS4 |
| edforge#1546 | Report the password set at first sign-in | SS5 |
| BA1 | Keep the user's `mfaEnabled` in step with Cognito when two-step changes | SS3, SS5, SS10 |
| BA2 | Admin endpoint to turn off another person's two-step | SS5, SS10 |
| BA3 | Record when, and by which school year, the workspace first locked; hide holders of deleted schools; support unlock | SS6 |
| BA4 | Optional `district` and `ward` on the user address | SS3 |
| BA5 | Profile photo upload | SS3 |
| BA6 | Email and SMS delivery that honours notification preferences | SS4 |

## Decisions (approved 27 Nov)

| # | Decision |
| --- | --- |
| D1 | One user list: remove Security Policies › User Assignments and redirect it to Users & access |
| D2 | Sidebar names as listed in SS1, grouped You, This school, Organization |
| D3 | IEMIS appears as "Government reporting" in the roles table |
| D4 | Notifications in Preferences ship behind a flag, off, until delivery exists |
| D5 | Two-step becomes required for organization admins two weeks after SS5 ships (backend flag) |
| D6 | Nepal address mapped onto today's fields until BA4 |

## Verification

**Every ticket.** Its seeded-data screenshots match its board in light and dark, and in Nepali with no missing-key text. These checks also hold:
- No raw ID or enum appears; dates follow the workspace calendar.
- Each write sends the right payload (`captured.writes`); a failed write shows the server's message.
- Stubs show "Waiting on the backend" and are listed in the PR.
- The old URL redirects.

**Morning walk.** The owner signs in to the tracking PR's preview and walks every Settings route and the shell in the test school, using the walk script in the tracking PR body.
