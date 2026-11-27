# Settings and Shell: implementation plan (revision 2, build brief)

**Governs the build from 27 Nov 2026.** Revision 1 was approved by the owner on 27 Nov, with decisions D1 to D6. This revision adds two things:
- the HQ coordination and compute-cost directive of 27 Nov, which sets the delivery and file scope
- the rules from the reviewed [proposal](settings-shell-proposal.md) (revision 2) that fit inside that scope

Where this plan and the proposal differ, **this plan governs the build**. The proposal is the record of the rules and the reviews.

Fourteen tickets, SS0 to SS13, bring Settings and the shell to the canvas (rev 3.1, 11 boards, in [../settings-shell/](../settings-shell/)). The proposal's extra tickets fold in here: SS1b's page-level gating, SS14's wizard fixes, and the SS8 split.

## 1. Delivery (HQ directive, 27 Nov)

1. **One branch, three checkpoints, three pushes.**
   - Work directly on `epic/settings-shell`. Open no ticket PRs.
   - Commit each ticket as its own commit, `feat(settings): SSn <what>`.
   - Push only when a checkpoint is complete. The epic's PR, shoaibrain/edforge-saas-frontend#694, runs CI on every push, and Actions minutes are capped (DR-035).

   | Checkpoint | Tickets |
   | --- | --- |
   | 1 | SS0, SS1, SS2, SS3, SS4 |
   | 2 | SS5, SS6, SS7, SS8, SS9 |
   | 3 | SS10, SS11, SS12, SS13 |

2. **Gates before every push,** run inside the cloud sandbox:
   - `pnpm turbo typecheck`
   - `pnpm turbo lint`
   - targeted `pnpm vitest run` for every touched package
   - `pnpm build:deploy`, the build Vercel runs. It catches per-app package builds that the others miss.
3. **Independent review per checkpoint,** before the push. A fresh subagent gets that checkpoint's diff and boards, not your conclusions, and checks quality, security, scale and maintainability.
   - Fix every real finding.
   - After the push, post a comment on #694 with the review summary, what was fixed, the gates and their results, and the rendered component for each ticket.
4. **UI checks with seeded data,** in the sandbox. Follow [docs/testing/agent-e2e-guide.md](../../../testing/agent-e2e-guide.md): seeded personas and a mocked API, never a real backend.
   - Run Playwright against each changed page as an organization admin and a principal, and as a teacher or parent where the page shows to them.
   - Exercise the controls and assert the writes (`captured.writes`).
   - Take screenshots in English and Nepali, light and dark.
   - Don't commit specs or baselines; `e2e/` is outside the file scope. Attach the screenshots to the checkpoint comment.
   - If the sandbox can't run browsers, say so in the comment and rely on vitest.
5. **At checkpoint 3,** also post:
   - a walk script for the Vercel preview: each Settings route, the persona, and what to check against its board
   - English and Nepali screenshots per page
   - the list of "Waiting on the backend" states
   - what was left undone

   Then request HQ review. Leave #694 as a draft. **Never merge to `main`.**
6. **Route first** (DR-029). Before editing, trace URL → `apps/shell/src/router.tsx` → page → tab → component, and name the rendered component in the checkpoint comment.

## 2. File scope (HQ directive)

**Edit only:**
- `apps/shell/**`
- `packages/i18n/src/locales/{en,ne}/settings.json`
- `packages/i18n/src/locales/{en,ne}/nav.json`

Put new strings under per-page keys in `settings.json` (`settings.<page>.*`), including Branding's new strings. Keep existing keys in `branding.json` and `common.json` as they are.

**Do not edit:**
- `apps/people/**` (the People redesign #696 is frozen)
- `packages/date-utils/**` (import it, don't change it)
- any other package
- `e2e/`, `scripts/`
- the backend repo

**Out of scope, so deferred.** List these as follow-ups in the checkpoint 3 comment:
- the `--area-settings*` tokens in `packages/theme`, and `ICON_ACCENT` in `packages/ui`
- aligning the client permission matrix in `packages/abac`. Gate inside the pages instead (below).
- the first-year warning in Academics › Calendar (`apps/academics`)
- committed Playwright specs and baselines

## 3. Backend state (27 Nov)

| Item | State | What the UI does |
| --- | --- | --- |
| edforge#1540 language preference | **Live in production** (#1559, `prod-2026.11.27-589acfa`) | Wire it: `PATCH /users/:id/preferences` with `language` |
| edforge#1546 password set date | **Live in production** | Wire it. Accounts activated before the date was recorded have none, so show "not available" for them |
| BA1 `mfaEnabled` in step with Cognito | Wave 3 (Platform Core) | For your own account, read Cognito (`fetchMFAPreference`). For other people, show an honest "Waiting on the backend" state |
| BA2 admin turns off another person's two-step | Wave 3 | No reset control; no lost-phone promise in copy |
| BA3 lock date and holder record | Wave 3 | The lock line has no date. Holders whose name is only an ID are hidden |
| BA4 `district` and `ward` on the address | Wave 3 | Province → `state`, Municipality → `city`, Street or tole → `street`. Ward and District are shown disabled, "Waiting on the backend". Pack nothing into `street2` |
| BA5 profile photo | Wave 3 | Change photo is disabled, "Waiting on the backend" |
| BA6 email and SMS delivery | Wave 5 epic | Notifications card behind a flag, off (D4) |
| Proposal items BA7 to BA22 | Not filed or scheduled | Take the stricter path: fixed lists, warnings, "—" for counts the client can't complete |

**Waiting states** live in one module, `apps/shell/src/lib/settings/pending-backend.ts`.
- **Look:** a disabled control with a short "Waiting on the backend" note. It never fakes success and never clicks through to an error (DR-028, P-003).
- **Logging:** the module logs the endpoint name only, never the payload.

## 4. Rules for every page

**Directive standards (Brain v1.2):**
- **DR-012:** no Co-Authored-By, Claude-Session or "Generated by" lines in commits, comments or bodies.
- **DR-002:** branch on archetype, with booleans named `isPabson` and never on Nepal or country. `ConfigurationTab.tsx:584` (`isNepal`) changes.
- **DR-003:** regional settings live only in WorkspaceSettings; no page shows or sends a school-level time zone or locale.
- **DR-024:** no regulator or archetype acronyms (IEMIS, CEHRD) in generic UI copy. Say "Government school ID" and "Government reporting".
- **DR-020:** dates through `@edforge/date-utils` (`bsOf`, `schoolDayOf`); never import `gregorianToBs` from `@aibrains/shared-types` directly.
- **DR-023:** teal is the only primary action. Crayon CSS tokens only, with no hard-coded hex. Inter on operator pages.

**Teal for Settings, inside the file scope:**
- `MODULE_HUE.settings` in `apps/shell/src/components/layout/Sidebar.tsx`, which is slate today.
- Settings components use the `--crayon-teal*` tokens directly.

**Server truth wins over the boards.** Rules are numbered as in the proposal, §5:
- The UI hides what the server refuses, and gates in the page, since `packages/abac` is out of scope.
- A 403 shows the mapped message for its `code`. Server text never shows raw: map each `code` to an i18n string in `settings.json`.
- The proposal's §6.1 lists every board change; apply each one in its ticket below.

**Copy:**
- English and Nepali for every new string.
- Values in words: Organization admin and Standard user; names, not IDs.
- Dates in the workspace calendar.
- No code comments unless the why is non-obvious.

**Fixtures:**
- Made-up people.
- Documentation IP ranges (192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24).
- No real emails, tenant IDs or pilot names.

**Open decisions:**
- **N1, the PABSON label for the local education agency.** Keep it in one label map (`apps/shell/src/lib/settings/org-labels.ts`). Use "District", as the boards show, unless N1 is decided before checkpoint 2; if it is, use the decided label.
- **N2, N3, N5 and N7.** Follow the proposal's recommendations below. Each is one reversible change if a director decides otherwise.

## 5. Tickets

Paths are under `apps/shell/src/` unless they say otherwise. Each ticket keeps the scope of revision 1 (the boards) plus the additions listed.

### Checkpoint 1

**SS0 · Settings parts and the teal hue**
- Build the page frame (breadcrumb names the page, one lead line), the setting row and card, the locked value, the card-plus-rail layout, the receipt preview and the language picker (native name first; English and Nepali only).
- **Reuse before building:**
  - `LockedValue`, `Switch` and `SummaryRail` from `@edforge/ui`
  - `SettingsRow`, `SettingsCard` and `SettingsFieldRow` from `components/settings/SettingsShared.tsx`
  - extend or replace these rather than adding a third set
- **Also:** the teal hue (§4), the `pending-backend.ts` waiting-state module (§3), the server-error `code` → i18n map, and multi-role fixture personas for vitest (a teacher who is also a parent, a principal of two schools, a GENERIC organization admin).
- A test per part.

**SS1 · Shell: sidebar, avatar menu, school switcher**
- **Sidebar** (`config/sidebar-modules.ts`):
  - groups You, This school, Organization, with the D2 names
  - the Organization page shows to organization admins only (N2)
  - a principal's people activity sits under This school
- **Language at sign-in**, in this order:
  1. the person's saved choice (`en` or `ne` only; the server default `en-US` counts as unset)
  2. the workspace language
  3. the browser
  - The device's current choice wins until the server holds a saved choice.
  - Saving from the avatar menu writes the device and `PATCH /users/:id/preferences`.
  - Add a test: a Nepali device user whose server value is still `en-US` stays in Nepali.
- **Avatar menu:** role in words; Your profile opens `/settings/account`; Settings opens `/settings`.
- **School switcher:**
  - Manage schools joins Create New School.
  - Copy translated.
  - No per-row year state: there is no summary endpoint, so per-row calls would be N+1.
- **Tenant query:** remove the deprecated `getSchoolYears` tenant query in `services/tenant.service.ts:292-298`, or the function itself if nothing uses it. Settings never sends a tenant ID.
- **Tests:** the first ones for UserMenu and SchoolSwitcher.

**SS2 · Settings home**
- A pulse band for organization admins: People, Schools, To check.
- **Totals:** if the user census hits its page cap (`lib/users-access.ts` `COUNT_PAGE_CAP`), show "—", never a partial number.
- **No district items:** no "schools without a district" item and no "reports group by district" strip; no report reads that link.
- **Link rows:** filtered by what the person can open.
- Others see a two-step strip only when theirs is off.

**SS3 · Your profile**
- A card for name, contact and address, plus a rail for how others see you, your roles, last sign-in, and two-step state (from Cognito for yourself).
- **Visibility copy:** "You and your organization's admins can see this", not "only you".
- **Address by archetype:**
  - PABSON as in §3 (BA4 row).
  - GENERIC keeps street, city, state, postal code and country.
- **Other fields:**
  - Email is read-only for standard users; an admin changes it.
  - Change photo is waiting (BA5).
  - The user ID is not shown; offer "Copy account ID for support" instead.

**SS4 · Preferences**
- Rows for Appearance, Language (live), Date order, Clock and Start in. Each saves at once.
- **Date and clock follow the workspace** until the server stores only values the person chose. Today it pre-fills `MM/DD/YYYY` and `12h`, so these rows save the person's choice but the workspace still wins on display.
- **Notifications card** behind a flag, off.
- **Tests:** translate the page, and add the missing route-shape test for `/users/:id/preferences`.

### Checkpoint 2

**SS5 · Sign-in & security**
- One page:
  - a gold strip while two-step is off
  - how you sign in
  - where you're signed in
  - recent sign-ins (5 rows, failures with their reason, Show more)
- **Honest copy:**
  - the password rule is 8 or more characters, with upper and lower case, a digit and a symbol
  - changing the password does not sign out other devices
  - no "every new device" alert claim
  - sign-out takes effect within an hour, because issued tokens live up to 60 minutes
  - recent sign-ins carry "Your organization's admins can also see this list"
  - no lost-phone note until BA2
- **Data:** the password set date is live (#1546).
- **Two-step setup:** an intro step before the QR (the QR is not shown by default).
- **Sign-in refusal** (`lib/auth/sign-in-errors.ts`): an admin refused for missing two-step gets a clear, translated message saying two-step is required for admins and to ask another admin or support. Today it shows "We couldn't sign you in".

**SS6 · Workspace**
- **Locked section:** currency, time zone, calendar and week.
  - Lock line: "Locked for every school once a school year opens. Only EdForge support can change them." No date until BA3.
- **Changeable section:** language (English and Nepali only), date order, clock, second calendar, number grouping.
  - Fixed lists for currency, time zone and locale; the server accepts any string.
- **Organization name:** read-only, with no logo or colour editor (N5).
- **Rail:** identity (the tier stays off screen; never show tier limits), then the receipt preview, labelled "Sample".
- **Copy:** delete "Schools can override these defaults".
- **Keeps:** `useFieldLockState` and the per-field lock toasts. The save bar reads "Save for all N schools".

**SS7 · Organization, and the new-school wizard**
- **Organization page:**
  - one page with schools grouped by local education agency, using the label map (N1)
  - a rail with the education authority and Groups
- **Edits:** "+ District" (or the N1 label), edit and delete are for organization admins only, gated in the page. Delete warns how many schools stay linked.
- **Wizard** (`components/settings/school-wizard/`), at `/settings/organization/schools/new`:
  - **Time zone:** remove the per-school time zone and the "you can override this per school" line (DR-003).
  - **Government school ID:** rename the IEMIS code field "Government school ID", 9 digits exactly. Today the message says 8–10; the server requires 9.
  - **Ed-Fi step:** remove Ed-Fi field names and "Title I Part A" from operator copy. Keep only the fields the server requires, with plain labels (DR-004, DR-005, DR-024).
  - Translate the wizard.
- **Tests:** the label map and the wizard's validation.

**SS8 · A school's profile**
- **Header:**
  - a context line with monogram, name, school code, status and the server's year name
  - underline tabs, with Activity renamed "Change history" and shown to organization admins only
- **Status menu** (admins only): only the moves the server allows.
  - Setting up → Active.
  - Active → Suspended, Inactive or Closed.
  - Suspended or Inactive → Active.
  - Closed is final.
- **Delete dialog:** says what happens. A school still setting up is removed for good; an active or suspended school becomes inactive.
- **Profile tab** (`tabs/ConfigurationTab.tsx`):
  - one save bar
  - sends only the fields that changed
  - read-only for principals (the server lets only admins change the profile and attendance)
  - while a year is active, grading scale, school days, start and end times, period length and calendar type show as locked, with the reason
  - the government code shows as a locked "Government school ID"
  - the school code never changes; the short name stays editable
  - `isNepal` → `isPabson`
- **Rail while setting up:**
  - a checklist built from `GET /schools/:id/activation-requirements` keys, through an i18n map
  - while the workspace is unlocked, the first item is "Check money, time and calendar", linking to Workspace
- **Opening the first year** in the School year tab (`tabs/AcademicSetupTab.tsx`): while the workspace is unlocked, the dialog names the values it will freeze for every school.
- **Rail when active:** "This school now", plus the Careful card (Rebuild, with typed confirmation).
- **Other tabs:** content unchanged.
- **Tests:** the existing tab tests stay green.

**SS9 · Branding**
- The school's document branding, edited in place with the save bar. Sections: identity, contact on documents, colours, logo and signature.
- **Uploads:** PNG and JPEG only, checked in the client before asking for an upload link. Logos render only through `<img>`.
- **Rail:** the receipt preview, labelled "Sample".
- **Keeps:** the permission gate (read-only without `configure branding`). New strings go in `settings.json`.

### Checkpoint 3

**SS10 · Users & access**
- **Pulse band:** replaces the stat tiles. If the census hits its page cap, totals show "—".
- **Copy:** Organization admin and Standard user. States read Active, Invited, Invite expired, Disabled. The line under a state comes from the last sign-in.
- **Drawer actions:**
  - **Self and last admin:** you can't change your own role, disable yourself or remove yourself, and the last active admin's actions are turned off. Show the server's reason through the code map.
  - **Role change:** the confirmation says the person will be signed out.
  - **Invitations:** Resend only for invited or expired accounts. "Cancel invitation" replaces Delete for invited and expired accounts, and active people get Disable only (N3).
  - **School roles:** ending one sets its expiry. Roles that come from a staff record read "Change in staff record", linking to People › Staff; don't edit `apps/people`.
- **Invite dialog:** a school picker.
- **Tests:** the four `users-access-*` tests updated.

**SS11 · Roles & permissions**
- **Route:** `/settings/roles`; `/settings/security-policies?tab=roles` redirects there.
- **Page:**
  - role chips and one card per role
  - "Held by N people", linking to Users & access filtered by role, with "—" past the census cap
  - the matrix grouped by area, with a legend; Compare and Only differences; no coverage %
  - IEMIS reads Government reporting (D3)
- **Assignments tab:** removed (D1); `?tab=assignments` redirects to `/settings/access`.

**SS12 · Activity**
- **Name:** `/settings/audit` is called Activity.
- **Layout:** segmented People and access or Academics; entries grouped by day.
- **Values:** `before` and `after` go through `fromServer`. `formatAuditValue` maps capitalised values. Times follow the workspace format.

**SS13 · Redirects and clean-up**
- **Redirects:**
  - `/settings?tab=*` goes to its page.
  - `/settings/security-policies` goes to `/settings/roles` or `/settings/access`.
- **Delete** the unrouted pages listed in revision 1 (`notifications`, `billing`, `danger`, `integrations`, `payment-gateways`, `fee-structures`, `school-configuration`, `school-departments`, `school-academic-years`, `edfi-export-preview`), plus:
  - `__tests__/school-academic-years.test.tsx`
  - `security-post-mvp.tsx`, once nothing imports it
  - `StatBand`, if unused in `apps/shell`
- **Locale keys:** don't delete by grep. `audit.enum.*` and `usersAccess.*` are built at runtime.
- **Navigation specs:** `e2e/tests/shell/settings-navigation.spec.ts` and `rbac-sidebar.spec.ts` will need updating, and `e2e/` is out of scope. List the exact expected changes in the checkpoint 3 comment.

## 6. Decisions

**Approved, 27 Nov:**

| # | Decision |
| --- | --- |
| D1 | One people list |
| D2 | Sidebar names and groups |
| D3 | IEMIS reads "Government reporting" |
| D4 | Notifications behind a flag, off |
| D5 | Admin two-step required. Backend date setting only; the preconditions are in the proposal §9 |
| D6 | Nepal address on today's fields. Narrowed by the directive: only the 1:1 fields map, and Ward and District wait for BA4 |

**Open in the proposal:** Q1 to Q10 (owner), N1 to N7 and E1 (directors). None blocks the build: each ticket above takes the default that is safe and easy to reverse.
