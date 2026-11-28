# Settings and Shell: what ships today (main at 378909ba, 26 Nov 2026)

Facts read from the code and a production walk in the test school. Verify a path before you edit it: trace URL → `apps/shell/src/router.tsx` → page → tab → component.

## Routes (under `protectedRoute` in `apps/shell/src/router.tsx`)

| Path | Component | Who sees it |
| --- | --- | --- |
| `/settings` | `pages/SettingsPage.tsx` (overview; `?tab=` is ignored) | everyone |
| `/settings/account` | `pages/settings/account.tsx` | everyone |
| `/settings/preferences` | `pages/settings/preferences.tsx` | everyone |
| `/settings/security` | `pages/settings/security.tsx` (tabs are local state) | everyone |
| `/settings/notifications`, `/settings/general` | redirect to preferences | – |
| `/settings/workspace` | `pages/settings/workspace.tsx` | `view settings:tenant` |
| `/settings/organization` | `pages/settings/organization.tsx` | edits need `manage education-organizations` |
| `/settings/organization/$orgType/$orgId` | `pages/settings/education-org-detail.tsx` | same |
| `/settings/organization/schools/new?leaId=` | `pages/settings/school-create.tsx` → `components/settings/school-wizard/SchoolWizard.tsx` | – |
| `/settings/organization/schools/$schoolId?tab=config\|academic-setup\|attendance\|structure\|grade-levels\|audit-log` | `pages/settings/school-detail.tsx` + `pages/settings/tabs/*Tab.tsx` | `view settings:school` |
| `/settings/access?q&account&role&school&view&person` | `pages/settings/people.tsx` | TenantAdmin |
| `/settings/audit?tab=people\|academics&school&person&from&to` | `pages/settings/audit.tsx` | TenantAdmin, or Principal at some school |
| `/settings/security-policies?tab=roles\|assignments` | `pages/settings/rbac-security.tsx` | `manage settings` |
| `/settings/branding` | `pages/settings/branding.tsx` | `view branding`; edit needs `configure branding` |
| `/settings/auth-debug` | `pages/settings/auth-debug.tsx` | dev builds only |

Unrouted files (dead): `pages/settings/{notifications,billing,danger,integrations,payment-gateways,fee-structures,school-configuration,school-departments,school-academic-years,edfi-export-preview}.tsx`; `security-post-mvp.tsx` is imported only for session and login-history rows.

## Endpoints the pages call

- **Account:** `GET/PATCH /users/:id`. The address is `street, street2, city, state (US list), postalCode, country (11)`.
- **Preferences:** `GET/PATCH /users/:id/preferences`.
  - The schema accepts `theme, language, timezone, dateFormat, timeFormat, weekStartsOn, notifications ({channels, categories} or flat {email, push, sms, digest}), defaultSchoolId`.
  - The page sends only theme, defaultSchoolId and notifications.
  - Saving `language` returns 500 until edforge#1540.
- **Security:**
  - `GET /users/:id/security`: `mfaEnabled` is stale, and `passwordLastChangedAt` = `activatedAt` once #1546 ships.
  - Sessions: `GET /users/:id/security/sessions`, `DELETE …/sessions/:sid`, `POST …/sessions/revoke-all?exceptCurrent=true`.
  - Login history: `GET …/login-history?cursor=`, with status and failure reason.
  - Password change and TOTP use Amplify through `@edforge/auth` (`changePassword`, `setUpTOTP`, `verifyTOTPSetup`, `updateMFAPreference`, `fetchMFAPreference`). There are no recovery codes.
- **Workspace:**
  - `GET/PATCH /tenants/:tenantId/settings`, which returns `isLocked`, `lockReason` (a fixed English sentence) and `lockHolders[] {schoolId, schoolName, yearId, yearName, activatedAt?}`.
  - The lock is sticky: once any school year activates it never lifts (manual support edit only).
  - Locked fields: currency, calendar system, timezone, week start. Always editable: language, date and time format, number format, BS toggle.
- **Organization:** `/education-organizations/{sea,leas,escs,networks(+/members),hierarchy}`, `PATCH /schools/:id {localEducationAgencyId}`.
- **School:**
  - `GET/PATCH /schools/:id` and `GET/PATCH /schools/:id/configuration`
  - status: `PATCH /schools/:id/status`, `DELETE /schools/:id`
  - `GET /schools/:id/activation-requirements` and `GET /schools/:id/audit-log?action=`
- **Users & access:**
  - users: `GET/POST /users` (with an Idempotency-Key), `PATCH/DELETE /users/:id`, `PATCH /users/:id/global-role`
  - invitations: `GET/POST /users/:id/invitations`
  - roles: `/users/:id/roles` (and `/:sid/change`), `GET /users/:id/timeline`
  - sessions: `GET /sessions/user/:id`, `POST /sessions/user/:id/revoke-all`
- **Audit:** `GET /audit/people`, `GET /academics/audit`.
- **Roles:** `GET /roles/defaults`, `GET /users/:id/roles/permissions/catalog`.
- **Branding:** `GET/PATCH /schools/:id/branding`, `POST /schools/:id/branding/assets/upload-url`.

## Shell

- **School switcher** (`components/layout/SchoolSwitcher.tsx`, in `Header.tsx`):
  - Data comes from `GET /schools?tenantId=`. TenantAdmin sees all schools, others their assignments, and students and parents a fixed label.
  - Search appears above 3 schools. Each row shows the user's role or the school code, with a Setup badge.
  - The footer has Create New School and no Manage link. The switcher is hidden when the sidebar collapses, and its copy is hardcoded English.
- **Avatar menu** (`Header.tsx` UserMenu):
  - Light and Dark are kept in localStorage `edforge-theme`.
  - EN and NP are kept in localStorage `edforge-language` with `i18n.changeLanguage`, and never reach the server. Only `en` and `ne` locales exist.
  - My Profile and Settings both navigate to `/settings?tab=account`.
- **Sidebar:** the Settings module in `config/sidebar-modules.ts`.
  - Overview
  - ACCOUNT: My Account, Preferences, Security
  - WORKSPACE: Workspace Settings, Organization, Users & Access, Audit trail, Branding, RBAC Security, and Auth Debug in dev
- **Hue:** `MODULE_HUE.settings = 'slate'` in `components/layout/Sidebar.tsx`; `--area-settings-soft/-ink` and `--accent-settings` live in `packages/theme/src/base.css`, with no base crayon.

## Reusable parts (`@edforge/ui`, `packages/ui/src/index.ts`)

| Part | Where |
| --- | --- |
| `PulseBand`, `PulseSection`, `StackBar`, `Flag` | `components/page-kit/Pulse.tsx` (Students, Classrooms, Agreements) |
| `StatBand` | `components/StatBand.tsx` (Users & access today) |
| `QuickLookPanel`, `QuickLookBlock`, `QuickLookLine` | `components/page-kit/QuickLookPanel.tsx` (Agreements, Payments, PersonDrawer) |
| `SegmentedControl` | `components/Tabs.tsx` |
| `PillSelect`, `SearchPill`, `YearChip` | `components/page-kit/` |
| `SelectionContextBar` | `components/header-zone/SelectionContextBar.tsx` |
| `InlineAlert`, `EmptyState` | `components/states/` |
| `Modal`, `ModalFooter` | `components/Modal.tsx` |
| `LanguageSwitcher` | `components/LanguageSwitcher.tsx` (unused) |
| `ActivityTimeline` | `components/page-kit/ActivityTimeline.tsx` |
| `UnsavedChangesBar`, `SettingsAlert` | `apps/shell/src/components/settings/SettingsShared.tsx` (shell only) |
| Toasts | `sonner`, one `<Toaster>` in `router.tsx` (guarded by `__tests__/single-toaster.test.ts`); `hooks/useWriteErrorToast.ts` |

## i18n

- Locale files are `packages/i18n/src/locales/{en,ne}/{settings,branding,nav,common}.json`.
- **Translated:** SettingsPage, account, security, workspace, organization, education-org-detail, school-detail, people, audit, AcademicSetupTab, StructureTab, AuditLogTab.
- **Hardcoded English:** preferences, ConfigurationTab, AttendancePolicyTab, school-create, auth-debug, SchoolSwitcher.
- **Mixed:** RBAC and GradeLevelsTab.

## Audit labels

`formatAuditValue` in `lib/audit-changes.ts` maps `globalRole` through `usersAccess.globalRole.<v>` (`TenantAdmin`, `StandardUser` only), and school roles through `usersAccess.schoolRole.<v>`. Everything else goes through `audit.enum.<v>`, which matches lowercase snake_case only. The `before` and `after` values never go through `fromServer`, so `TenantUser` shows raw.

## Tests

- **Runner:** vitest (`pnpm test`, jsdom). E2E is Playwright (`playwright.config.ts`); read `docs/testing/agent-e2e-guide.md`.
- **Existing Settings tests:**
  - `pages/settings/__tests__/`: audit-trail-page, branding-page-permission-gate, rbac-role-matrix, school-academic-years, school-audit-log-tab, security-sessions-tab, security-two-step, users-access-{page,actions,drawer,invite}
  - `pages/settings/tabs/__tests__/*`
  - `hooks/useFieldLockState.test.tsx`, `hooks/__tests__/useResolvedSettings.test.tsx`
  - `lib/__tests__/{audit-changes,audit-subjects,audit-trail,users-access}.test.ts`
- **Gaps:** Header, UserMenu and SchoolSwitcher have no tests, and nothing pins `/users/:id/preferences`.
- **Route-shape guards:** `services/__tests__/tenant.service.routes.test.ts`, `p0-2-route-methods.test.ts`, `users.service.*`.
- **Build gate:** `pnpm build:deploy` (`scripts/build-deploy.sh`).
