# Settings and Shell (Wave 4): proposal for review

| | |
| --- | --- |
| From | Engineering specialist (the Claude Code session that designed Wave 4) |
| To | Chief of Staff, for Product & Design, Engineering, Quality & Trust and Business |
| Date | 27 Nov 2026, revision 2 (after four director reviews, §13) |
| Status | Proposed. The CEO approved the design and plan on 27 Nov (D1 to D6). This document adds the business rules, backend gaps, checks, release plan and reviews, and asks for the decisions in §14. |
| Code checked | backend `main` 93868415; frontend `epic/settings-shell` 3380d7f7 (`main` 34c8f3bb minus 5 portal and landing commits that don't touch Settings) |
| Tags | [verified] read in the code by the author or a reviewer · [from doc] from a document · [assumption] not checked |
| Update, 27 Nov evening | HQ's coordination and compute-cost directive now governs delivery: three checkpoint commits on `epic/settings-shell`, no ticket PRs, and a fixed file scope. #1540 and #1546 are live in production (`prod-2026.11.27-589acfa`). BA1 to BA5 are scheduled for Wave 3 and BA6 for a Wave 5 epic. The build brief is [settings-shell-implementation-plan.md](settings-shell-implementation-plan.md), revision 2. |

## 1. The ask

**Approve the revised Settings and Shell build, release it in three steps after the pilot finance fixes land, and decide the nine CEO questions in §14.**

- **What:**
  - 18 frontend tickets (SS0 to SS14, with SS1b and SS8 split three ways) bring Settings, the avatar menu, the school switcher, the sidebar and the new-school wizard in line with the approved design and with the rules the server enforces.
  - The backend list grows from 8 items to 24, two of them already built (§8). None blocks the frontend: where a backend item is missing, the UI takes the stricter path and shows nothing false.
- **Why:**
  - Settings is where an organization sets up schools and manages people. Today it shows US Ed-Fi labels to a Nepal tenant, raw IDs and enum values, two people lists that disagree, a language that isn't kept, and copy that says schools can override regional settings, which DR-003 forbids (§2).
  - It also lets a principal freeze currency and calendar for every school, permanently, with one click (§5 rule 2).
- **How:**
  - Cloud sessions build each ticket as a PR into `epic/settings-shell`.
  - The CEO walks the Vercel preview and merges to `main` at three release points: Shell and You, then School and Organization, then People.
  - A merge to `main` goes straight to production, and there is no CI, so each release is a separate walk and merge.
- **CEO time:** 6 to 8 hours over 3 to 5 weeks [assumption, from the Business review]. That covers this decision, the #1559 decisions and deploy (#1540 and #1546 ride on it), 3 to 5 backend deploy approvals, three walks, and setting the admin two-step date (D5).
- **What it does not do:**
  - A second school is already self-serve (Create New School in the switcher), and this makes that path correct.
  - A second organization still needs the operator, because there is no sign-up, pricing or terms. That stays out of scope (§6).

## 2. What is wrong today

Seen in production in the test school on 26 Nov, read-only [verified], and in the code on `main` [verified].

| Area | Today | Effect |
| --- | --- | --- |
| Language | The avatar menu keeps it on the device only; i18n reads the device, then the browser (`packages/i18n/src/config.ts:119-121`); saving it to the server returns 500 (#1540) | Nepali users lose their language on a new device |
| Preferences | No language, date or clock rows. The server pre-fills US values (`en-US`, `MM/DD/YYYY`, `12h`, `America/New_York`) on first read (`user.entity.ts:154-172`), so an unset value looks chosen | Choices that can't be made, or US formats that look like choices |
| School switcher | No school year state; no Manage schools link; English only | Admins of several schools can't see which is ready |
| People lists | Users & access (63) and Security Policies › User Assignments (41) disagree | Admins don't know which is true |
| Roles | A coverage % with no meaning; IEMIS named in generic UI (DR-024) | Noise and an archetype term |
| Sign-in & security | QR shown at once; no recovery codes; "Password never changed" is false | Weak set-up and a false statement |
| Workspace | Raw school IDs and duplicates in the lock list; copy says schools can override regional settings | Says what DR-003 forbids |
| Your profile | US address (state list, postal code, +1 phone) | Wrong for Nepal |
| Organization | US Ed-Fi labels (SEA, LEA, ESC, a Texas website) | Looks unfinished to a Nepal admin |
| New-school wizard | A per-school time zone "you can override" (DR-003); Ed-Fi field names (DR-004, DR-005); "IEMIS code, 8–10 digits" (DR-024), while the server needs exactly 9 (`SchoolWizard.tsx:250`, `schools.service.ts:367`) | The one onboarding path teaches wrong rules |
| Activity | Raw values such as `TenantUser`; two pages both called "Activity" | Unreadable audit trail |
| Permissions on screen | Principals see district, school profile and attendance controls that the server refuses (§4) | 403 errors after a click |

## 3. Who uses Settings

| Persona | Scope | What they do in Settings |
| --- | --- | --- |
| Organization admin (`TenantAdmin`) | Every school | Workspace, schools, districts, people, roles, activity, document branding |
| Principal | Their schools | Read their school's profile; change its school year, grade levels and document branding; read their school's people activity |
| Vice principal | Their schools | As principal, minus people activity and role assignment |
| Staff (teacher, accountant, counselor, nurse, staff) | Their schools | The You pages only |
| Teacher who is also a parent | Both | The You pages. The switcher lists the schools they work at. Roles are combined, so there is no "acting as" mode. |
| Student, parent | Portal | The You pages, from the portal avatar menu |
| EdForge support | Outside the tenant UI | Unlock regional settings, recover an admin who lost their phone. Today these are manual production edits that need the CEO's approval, and there is no runbook (BA3, D5). |

## 4. How Settings is organized

**Each setting lives at exactly one level, and the page that shows it says which.** There are three levels, which are the sidebar groups the CEO approved (D2). §5 lists the rules the server enforces; the "Who changes it" column follows them.

| Group | Page | URL | Data belongs to | Who sees it | Who changes it |
| --- | --- | --- | --- | --- | --- |
| You | Your profile | `/settings/account` | the person | everyone | the person (name, display name, phone, address); an admin can also edit it |
| You | Preferences | `/settings/preferences` | the person | everyone | the person |
| You | Sign-in & security | `/settings/security` | the person | everyone | the person |
| This school | School profile and its tabs | `/settings/organization/schools/$schoolId` | one school | admin, principal, vice principal | Profile, attendance, rooms and departments, status and delete: admin only. School year: `scheduling:edit` there. Grade levels: `gradelevels:edit`. |
| This school | Branding | `/settings/branding` | one school's documents (receipts, report cards) | `view branding` | `branding:configure` at that school (admin, principal) |
| This school | Change history (tab) | on the school page | one school | admin only | nobody |
| Organization | Workspace | `/settings/workspace` | the organization | admin | admin |
| Organization | Organization | `/settings/organization` | education authority, municipalities or districts, groups, the school list | admin only (N2) | admin |
| Organization | Users & access | `/settings/access` | the organization's accounts | admin | admin |
| Organization | Roles & permissions | `/settings/roles` | role definitions (fixed in V1) | `manage settings` | nobody |
| Organization | Activity | `/settings/audit` | people and access changes, academics changes | admin; a principal for their school | nobody |

**How the levels behave:**

- **Display preferences beat the workspace; regional settings never do.**
  - Date order and clock come from the person, then the workspace, then the system default. That order applies only to values the person chose (BA13). Until BA13 ships, the workspace wins, because the server's pre-filled US values can't be told apart from choices.
  - Currency, time zone, calendar and week start come only from the workspace (DR-003).
- **The language applied at sign-in** is, in order:
  1. the person's saved choice
  2. the workspace language
  3. the browser
  - The device's current choice wins until the server holds a saved choice. Until BA13, only `en` and `ne` count as saved; the server's default `en-US` does not.
- **"This school" is one school at a time, and the switcher and the URL always agree.**
  - Opening a school's profile sets the switcher to that school.
  - Switching school while on a school page opens the new school's page.
  - Branding follows the switcher.
- **Labels follow the archetype, never the country** (DR-002). One label map turns Ed-Fi names into the tenant's words. Under PABSON they read Education authority, Municipality (N1) and Group; GENERIC keeps State education agency, Local education agency and Network.
- **The UI hides what the server would refuse, as a courtesy.** Every write is checked on the server (§9). SS1b brings the client permission matrix (`packages/abac/src/permissions.ts`) into line with the server. Today the matrix gives principals district, school-profile and attendance edits, and the school's history tab, which the server refuses.
- **The rules in §5 win over the boards.** §6.1 lists every place the boards disagree with a rule, and the build follows the rule.

## 5. Business rules: one organization, many schools

What the backend enforces on `main` 93868415 [verified]. Paths are under `server/application/microservices/identity/src/` unless they say otherwise. **Gap** marks a rule with an item in §8.

### 5.1 Ed-Fi mapping

Ed-Fi alignment is at the reporting boundary (DR-005). This proposal changes no stored model; it names things correctly on screen.

| On screen (PABSON / GENERIC) | Ed-Fi entity | Rule today |
| --- | --- | --- |
| Organization | none (the tenant) | Archetype, country, tier and subdomain are write-once (`packages/shared-types/src/schemas/identity/tenant.schema.ts:97-116`) |
| Education authority / State education agency | `StateEducationAgency` | One per organization; its ID can't change after creation (`education-organizations/education-organizations.service.ts:96-123`) |
| Municipality / Local education agency | `LocalEducationAgency` | Optional on a school; a school can move or be unlinked (`schools/schools.service.ts:780-828`). No report reads this link today: Flash I uses the school's 9-digit government code. |
| Service center | `EducationServiceCenter` | Shown only when one exists |
| Group / Network | `EducationOrganizationNetwork` and its association | No overlap or duplicate check; removing a member deletes it for good (`education-organizations.service.ts:805-918`) |
| School | `School` (categories, grade levels, identification codes, address, telephones) | Status maps to `OperationalStatusDescriptor` at export [assumption: the mapping isn't confirmed] |
| School year, terms | `SchoolYearType`, `Session` | Years in one school can't overlap; terms sit inside their year (`academic-years/academic-years.service.ts:136-142`) |
| A staff member's school assignment | `StaffEducationOrganizationAssignmentAssociation` | The staff export maps `StaffSchoolAssignment.beginDate` (`staff.mapper.ts:251`). The school roles in Users & access are platform authorization, not Ed-Fi data. |
| Organization role | none (authorization) | – |
| Grade levels | `GradeLevelDescriptor`, at reporting only (DR-004) | – |
| Regional settings, branding, preferences, sessions, activity | none | – |

### 5.2 The rules

**Organization and regional settings**

1. **Regional settings lock for good** the first time any school year at any school becomes active (`academic-years/academic-years.service.ts:537-585`; `tenants/tenants.service.ts:422-425`).
   - Locked: currency, time zone, calendar and week start.
   - Still editable: language, date and time formats, number format and the second calendar.
   - The only way to unlock is a manual production edit. If the lock write fails, the year still opens (**gap**, BA3).
2. **A principal can trigger that lock** from two places: the school's School year tab and Academics › Calendar (`apps/academics/src/routes/calendar/index.tsx:68,376`). Opening a year needs only `scheduling:edit` at that school (`academic-years/academic-years.controller.ts:129-130`). **Gap**, BA19: only an organization admin should open the first year, after confirming the workspace (the existing `workspaceConfirmedAt` step, `tenants.service.ts:332-359`).
3. **The server accepts any string for currency, time zone and locale** (`tenant.schema.ts:173-183`). The UI uses fixed lists. **Gap**, BA7.
4. **A school record can still hold its own time zone and locale** (`packages/shared-types/src/identity/field-governance.ts:51-70`). This breaks DR-003. **Gap**, BA18. No Settings page will show or send them.

**Municipalities, districts and groups**

5. **Only organization admins change the education authority, municipalities or districts, or groups.** Anyone signed in can read them (`education-organizations/education-organizations.controller.ts:104-492`); see the held read-scope items in §9.
6. **Deleting a municipality marks it inactive** (`operationalStatusDescriptor`, not `isActive`). Its schools stay linked, and the hierarchy still returns it (`education-organizations.service.ts:370-404`). **Gap**, BA9. The dialog says how many schools stay linked.

**Schools**

7. **Only organization admins create, edit, configure, change status of or delete a school** (`schools/schools.controller.ts:70-386`). That includes attendance policy, which is written through `PATCH /schools/:id/configuration`.
   - Principals change the school year, grade levels and document branding.
   - Staff see only schools where they hold an active role (`schools.service.ts:210-241`).
8. **Codes:**
   - The school code is unique in the organization and never changes.
   - The short name is unique on create only (**gap**, BA10) and stays editable.
   - The 9-digit government school code (`emisSchoolCode`) is required for PABSON, unique across all organizations, and never changes (`schools.service.ts:348-445`; `field-governance.ts:35`).
9. **Status moves:**
   - Setting up → Active.
   - Active → Suspended, Inactive or Closed.
   - Suspended or Inactive → Active.
   - Closed is final.

   Activation runs the archetype's checklist: GENERIC needs an active, current year, and PABSON adds at least 4 terms, a bell schedule and a generated calendar (`packages/shared-types/src/archetype/activation-requirements.ts:65-114`). Closing needs no active year (`schools.service.ts:1079-1137`).
10. **Deleting a school:**
    - A school that is still setting up is removed for good. This conflicts with DR-019 (**gap**, BA11).
    - An active or suspended school becomes inactive.
    - Inactive or closed schools can't be deleted (`schools.service.ts:1470-1515`).
    - School deletes are not audited (**gap**, BA8).
11. **While a school has an active year, some of its fields lock:** grading scale, school days, start and end times, period length and calendar type (`schools.service.ts:1620-1641`).
    - The code has an admin override that is only logged. Whether a request can reach it past the validation pipe is not verified.
    - `PATCH /schools/:id/grade-levels` has no year lock and no version check (`schools.service.ts:932-1010`).
    - The lock check runs whenever a locked key is present, even if its value is unchanged. So the Profile tab sends only the fields that changed, per endpoint.

**School years**

12. **Years:**
    - One current year per school.
    - The first year becomes current on its own.
    - Years can't overlap.
    - Year status has no transition table and no limit on active years per school (`academic-years.service.ts:422-454`). **Gap**, BA12.

**People and roles**

13. **Roles:**
    - **Organization role:** Organization admin (`TenantAdmin`) or Standard user (`TenantUser`; the token says `StandardUser`).
    - **School roles:** each person has one assignment per school holding one or more of the 9 school roles. Permissions are the union of those roles, and a deny wins (`roles/roles.service.ts:783-803`).
    - **Dates:** an assignment has an expiry date and no start date.
    - **No custom roles.**
    - **Gap, BA17:** the server's default permissions give Principal district and school-settings rights that no endpoint honours (`common/entities/role-assignment.entity.ts:242-243`). Roles & permissions would show them.
14. **Who manages whom:**
    - Organization admins manage everyone.
    - A principal can assign, change or end roles junior to their own at a school where they are principal. They can't act on themselves, can't grant Principal and can't reactivate a role (`roles.service.ts:98-128, 703-737`).
    - Creating, disabling or removing people and changing organization roles are for organization admins only (`users/users.controller.ts:73-391`).
    - People › Staff has a second create-and-assign path, from the staff record (`CreateUserModal.tsx:191`, `AssignToSchoolModal.tsx`). Roles that come from a staff record are changed there.
15. **Self and last-admin protection:**
    - Nobody changes their own organization role, disables themselves or removes themselves.
    - The last active organization admin can't be demoted, disabled or removed (`users/users.service.ts:1649-1663`).
16. **Account life:**
    - An invitation lasts 7 days, and Resend works for invited or expired accounts (`users/account-status.ts:8`).
    - Disable turns sign-in off and ends sessions, but keeps roles.
    - "Delete" is a reversible deactivation: sign-in off, roles ended, history kept, restored by Enable (`users.service.ts:680-789`).
    - Changing someone's organization role ends their sessions (`users.service.ts:1290-1295`).
    - Access tokens already issued stay valid for up to 60 minutes after any of these.

**Sign-in and security**

17. **Security policy is the same for every tenant.** Passwords need 8 or more characters with upper and lower case, a digit and a symbol. Two-step is optional and uses an authenticator app only (`server/lib/tenant-template/identity-provider.ts:85-103`). There is no tenant policy page, and none is proposed.
18. **Admin two-step already has a switch, but one switch for the whole platform.**
    - The setting is a single date for every tenant (`CDK_PARAM_TENANT_ADMIN_MFA_REQUIRED_FROM`, `server/bin/ecs-saas-ref-template.ts:157`). So the rollout can't start with the internal tenant first (DR-026).
    - The 7-day grace counts from the Cognito account's creation date (`server/lib/auth-events/lambda/post-auth/handler.ts:331-360`). People promoted to admin, reinvited, or whose two-step is reset therefore get no grace. **Gap**, BA21.
    - Once the date passes, an admin without two-step is refused at sign-in, sees only "We couldn't sign you in", and can't set up two-step at sign-in.
    - Whether production sets this date today is not verified.
19. **Who can see sign-in history:**
    - It is kept for 180 days (`security/security.service.ts:88`).
    - An admin can read anyone's (`security.service.ts:947-950`).
    - The last sign-in IP on the user record never expires (`users/account-status.ts:61`).
    - **Gap**, BA22.

**Branding**

20. **Branding is stored in three places:**
    - the tenant row: sign-in page logo, favicon, colours and custom domain
    - workspace settings: organization name, logo and colours, which only the Workspace page reads
    - each school's document branding: logo, signature and letterhead (`branding/branding.service.ts:119-166`)

    The Branding page edits the school's document branding (N5).
21. **Uploads:**
    - logo: PNG, JPEG or SVG up to 2 MB
    - signature: PNG or JPEG up to 1 MB
    - letterhead: PNG, JPEG or PDF up to 5 MB
    - Upload links last 5 minutes (`branding/branding.types.ts:6-24`).
    - The PDF renderer takes only PNG and JPEG [from doc], so SVG logos go (**gap**, BA20).

**Activity**

22. **People and access activity** can be read by organization admins, and by a principal for their own school (`roles/people-audit.reader.ts:22-47`). A school's own change history is for admins only (`schools/schools.controller.ts:118-119`).
23. **Audit coverage has holes:**
    - Not audited: workspace and organization changes (logs only), school deletes, municipality and group changes, and an admin signing someone out (`sessions/sessions.service.ts:311-389`). **Gap**, BA8.
    - Audit rows never expire and copy names and emails (`common/services/people-audit.service.ts:64-75`).
    - An audit write that fails does not stop the change.

**Lists at scale**

24. **The client pages through at most 5 pages of 100 people**, and each page runs about 100 role queries (`users.service.ts:1150-1170`; `apps/shell/src/lib/users-access.ts:21-22`). Above 500 accounts, including students and parents, totals can't be counted. **Gap**, BA14.
25. **Schools come back 50 at a time with no cursor**, and with no school-year state (`schools.service.ts:690-698`). **Gap**, BA15.
26. **Other unpaged reads:**
    - The hierarchy reads one page of at most 1 MB (`education-organizations.service.ts:961-978`). **Gap**, BA16.
    - Lock holders are worked out with two unpaged scans on every shell and Finance load (`tenants.service.ts:228-294`). Folded into BA3.

**Tenant boundary**

27. **The tenant comes from the sign-in token,** and each request's database access is limited to that tenant (`server/application/libs/auth/src/jwt.strategy.ts:140-151`). The checks found access gaps near the endpoints Settings uses; details are held for Quality & Trust (§9). Settings itself will not send a tenant ID in a query (SS1).

## 6. Scope

**In:**
- **Shell:** avatar menu, school switcher, Settings sidebar.
- **You:** Your profile, Preferences, Sign-in & security, and the admin two-step refusal message at sign-in.
- **This school:** the school page header, Profile tab, set-up checklist and Change history tab, plus Branding. Also the first-year warning in the School year tab and in Academics › Calendar.
- **Organization:** Workspace, Organization, the new-school wizard (SS14), Users & access, Roles & permissions, Activity.
- **Permissions:** the client matrix matches the server (SS1b).
- **Clean-up:** redirects from old URLs, and deleting 11 unrouted files.

**Out:**
- **School tabs:** the content of the School year, Attendance, Rooms and departments and Grade levels tabs. They move into the new frame unchanged, apart from the first-year warning.
- **Other areas:** Finance configuration, and phone layouts (P-008).
- **Backend-dependent features:**
  - Notification delivery (BA6), whose card ships behind a flag that is off (D4).
  - Profile photos (BA5, deferred).
- **Not in V1:** custom roles, single sign-on and tenant password policy.
- **Organization onboarding:** self-serve onboarding of a new organization (sign-up, pricing, terms), and any showing or enforcing of tier limits (Q8).

**Done means:**
- Every page in scope matches its board in light and dark, in English and Nepali, except the exceptions in §6.1. Pages with no board (school creation, education-org detail, unchanged tabs) keep today's layout, with corrected copy.
- No raw ID, enum value, archetype term or English-only date appears on screen. Server errors show by their `code`, through i18n, never as raw server text.
- Every write sends the payload the server expects, checked against shared-types schemas.
- No control in production calls an endpoint that is not live. A build check enforces this (C2).
- The CEO has walked each release on its preview.

### 6.1 Where the boards and the rules disagree (the rules win)

| Board | Change |
| --- | --- |
| Main | Principals have no Organization group. Their school's people activity sits under This school. The teacher-and-parent persona has no "Acting as" toggle and sees only the schools they work at. |
| Main | "Only you see and change these" becomes "You and your organization's admins can see this." The "Reports group schools by district" strip and the "schools without a district" item go (P-004: no report reads the link). |
| Main, Workspace | The sentence "teachers and families can't use it until it's active" goes; no such gate exists [verified]. |
| School | School days, times and period length are locked while a year is open. The government school code shows as a locked "Government school ID". The code that never changes is the school code; the short name stays editable. The year uses the server's year name everywhere. The history tab is "Change history", for admins only. The district and education authority show read-only. |
| School | The checklist is built from the server's activation keys. While the organization is unlocked, its first item is "Check money, time and calendar", linking to Workspace. |
| Workspace | Organization name read-only; no logo or colour editor (N5). Lock line: "Locked for every school once a school year opens. Only EdForge support can change them." When the lock date is unknown, show no date. |
| Organization | An admin-only "+ Municipality" control. Labels from the PABSON label map (N1). |
| Access | The viewer can't change their own role or disable themselves. The last admin's actions are turned off, with the reason. The role-change confirmation says the person will be signed out and, once D5 is on, needs two-step at their next sign-in. "Cancel invitation" replaces Delete for invited and expired accounts; active people get Disable only (N3). The invite dialog has a school picker. Roles that come from a staff record read "Change in staff record". |
| Security | The password rule reads 8 characters, not 12. Changing the password does not sign out other devices; the copy stops saying so. No "every new device" alert claim. The lost-phone note appears only once BA2 is live. Recent sign-ins carry the line "Your organization's admins can also see this list." Fixtures use documentation IP ranges. |
| Branding | PNG or JPEG logos only. The receipt preview is labelled "Sample". |

## 7. Delivery

### 7.1 Tickets

Frontend, in `shoaibrain/edforge-saas-frontend`. Sizes are estimates [assumption]: S is under half a day of agent time, M is about a day.

| Release | Ticket | What | Size | Backend it waits for (until then) |
| --- | --- | --- | --- | --- |
| 1 | SS0 | Settings parts, built on `LockedValue`, `Switch`, `SummaryRail` (`@edforge/ui`) and `SettingsRow`/`SettingsCard`, replacing rather than adding a third set. Also: the teal hue, the stub module and its production build check, the server-error `code` → i18n map, multi-role and GENERIC fixture personas | M | – |
| 1 | SS1 | Sidebar names and groups, avatar menu, school switcher. Language order (§4); drop the `tenantId` query; Manage schools link | M | #1540 (language saves to the device only); BA15 (no year state in the switcher) |
| 1 | SS1b | Client permissions match the server for districts, school settings, attendance, the school history tab and calendar rebuild (E1). Includes a parity test per persona and write | S | – |
| 1 | SS2 | Settings home: pulse band and link rows | S | BA14 (totals above 500 show "—") |
| 1 | SS3 | Your profile | M | BA4 (address form unchanged); BA1 (two-step state read from Cognito for your own account) |
| 1 | SS4 | Preferences: language, date order, clock, start in; notifications behind a flag that is off | M | #1540; BA13 (workspace wins for date and clock) |
| 1 | SS5 | Sign-in & security on one page, the two-step intro, honest copy, the admin two-step refusal message at sign-in | M | #1546 ("not available"); BA2 (no lost-phone note) |
| 2 | SS6 | Workspace: locked and changeable sections, lock line, fixed lists, read-only organization name | M | BA3 (no lock date); BA7 |
| 2 | SS7 | Organization: schools grouped by municipality, authority and groups, delete warning | M | BA9 (warning only); BA16 |
| 2 | SS14 | New-school wizard: no per-school time zone, generic labels, a 9-digit Government school ID, translated | M | BA18 |
| 2 | SS8a | School header: status menu with the allowed moves only, delete dialog naming the effect, Change history tab for admins | S | BA11 (dialog says "permanent" for a school still setting up) |
| 2 | SS8b | Profile tab: one save bar, sends changed fields only, shows locked fields, branches on archetype not `isNepal` (`ConfigurationTab.tsx:584`) | M | – |
| 2 | SS8c | Set-up checklist from activation keys; first-year warning in the School year tab and Academics › Calendar | S | BA19 (warning only) |
| 2 | SS9 | Branding: school document branding edited in place, sample receipt, PNG and JPEG | S | BA20 |
| 3 | SS10 | Users & access: pulse band, drawer order, self and last-admin rules, Cancel invitation, school picker, sign-out warnings | M | BA14; BA2 (no reset control) |
| 3 | SS11 | Roles & permissions at `/settings/roles`; one people list (D1) | M | BA17 (Principal rows show only honoured rights); BA14 ("held by" shows "—") |
| 3 | SS12 | Activity: plain values, grouped by day | S | BA8 (workspace changes absent) |
| 3 | SS13 | Redirects and clean-up, including `__tests__/school-academic-years.test.tsx`. Locale keys under `audit.enum.*` and `usersAccess.*` are built at runtime and must not be deleted by grep | S | – |

SS1b comes before SS7, SS8 and SS11. SS7 comes before SS14 and SS8a to SS8c. Inside a release, tickets run in table order.

### 7.2 Per ticket (binding for the build session)

1. Branch from the tip of `epic/settings-shell`. Trace URL → router → page → component, and name the rendered component in the PR (DR-029).
2. **Gates:** typecheck, lint and vitest for the touched packages, then `pnpm build:deploy`, which is the build Vercel runs.
3. **Independent review** by a fresh agent, given the diff and the board, not the author's conclusions. It covers quality, security, scale and maintainability. Every real finding is fixed and recorded in the PR.
4. **Seeded Playwright specs:**
   - Specs run on personas for organization admin, principal, a teacher who is also a parent, and a principal of two schools, in PABSON and GENERIC.
   - Mocks are parsed with the shared-types schemas, so they can't drift from the contract. Error mocks use the `{code, message}` envelope.
   - Each hidden control gets a spec that the server's 403 is handled.
   - Screenshot baselines in light, dark and Nepali are committed.
5. **QA note in the PR**, in Quality & Trust's format (§10).
6. Merge the ticket PR into the tracking branch with a merge commit (Q3). The next ticket starts from the new tip.

### 7.3 Releasing

For each of the three releases:

1. Merge `main` into the tracking branch (no rebase), and run `pnpm build:deploy` on the result.
2. The CEO walks the preview built from that exact commit, with a network log open: no 4xx or 5xx, no tenant query, no third-party host. The walk script is in #694.
3. Write down the current production deployment, so a Vercel rollback is one step [not verified: the rollback path].
4. Pause other frontend merges to `main` until the release lands.
5. Merge on a Saturday, Nepal time (the pilot's week runs Sunday to Friday), and never in the same week as a pilot finance repair. Tell the pilot what moved, in Nepali and English:
   - the people list is now one list
   - the Settings names changed
   - Delete is now Cancel invitation
   - the audit trail is now Activity

Release 1 holds until the pilot finance items are closed (#895 → FIN-AG.4 → #905, and #507), unless the CEO says otherwise (Q1). After release 1, a new PR from the same tracking branch carries releases 2 and 3 (Q2).

## 8. Backend work

Ordered by when the frontend wants each item. All are proposals for the Platform Core backlog unless noted. Ranking against the Queue is the Chief of Staff's call; the Business review recommends ranking every item below Queue items 1, 2 and 4 (pilot finance, #1559, #833 and #853). Sizes are estimates [assumption].

| # | What | For | Size | State |
| --- | --- | --- | --- | --- |
| #1540 | Saving `language` returns 500 | R1 | done | Live in production (#1559) |
| #1546 | Report when the password was set | R1 | done | Live in production (#1559); older accounts have no date |
| BA13 | Store only values the person chose; language is `en` or `ne` | R1 | S | New |
| BA4 | Optional address fields, reusing `wardNumber`, `municipality`, `district` and `province` from `schemas/common.ts:144-176`; needs a shared-types publish (DR-017). Replaces D6 (Q10). | R1 | S | Acknowledged on #1569 |
| BA1 | `mfaEnabled` matches Cognito. The backend agent proposes reading Cognito on user reads; the Engineering review proposes writing it in the post-auth trigger, which already calls AdminGetUser. Engineering chooses. | R1 | S | Acknowledged |
| BA19 | Only an organization admin opens the first school year, after confirming the workspace (`workspaceConfirmedAt`) | R2 | S | New |
| BA3 | Save the lock holder and date when the lock is set; scan only on the admin route; fail or retry the activation if the lock write fails; unlock through an operator script with a runbook, a named owner and a turnaround | R2 | M | Acknowledged (as narrower) |
| BA7 | Server lists for currency, time zone and locale | R2 | S | New |
| BA18 | Schools can't hold their own time zone or locale (DR-003) | R2 | S | New |
| BA9 | Refuse deleting a municipality that still has active schools | R2 | S | New |
| BA10 | Re-check the short name on update | R2 | S | New |
| BA11 | Soft-delete a school still setting up (DR-019) | R2 | S | New |
| BA12 | Year status transitions; at most one active year per school | R2 | S–M | New |
| BA15 | Schools: a cursor, and a current-year summary per school | R2 | M | New |
| BA16 | Paged hierarchy, filtered by status | R2 | S–M | New |
| BA20 | PNG and JPEG logos only | R2 | S | New |
| BA14 | People counts by status and role, plus signed in during the last 30 days (the code already calls this B23) | R3 | M | New |
| BA17 | Remove the default Principal rights that no endpoint honours | R3 | S | New |
| BA8 | Audit workspace and organization changes, school deletes, municipality and group changes, and an admin signing someone out | R3 | S–M | New |
| BA22 | Sign-in IPs: decide who may read them and set an expiry on the last sign-in IP | R3 | S | New |
| BA2 | An admin turns off another person's two-step. Spec from Quality & Trust: the caller has two-step; never on yourself; the target is read from the caller's tenant; a reason; an audit row; global sign-out; a grace period. The IAM grant exists; the route four-step applies. | before D5 | S–M | Acknowledged |
| BA21 | The admin two-step grace starts at promotion, reissue or reset, not account creation | before D5 | S | New |
| BA5 | Profile photo upload | deferred | M | Acknowledged; proposed out of V1 |
| BA6 | Email and SMS delivery | own epic | L | Acknowledged |
| Held | Access gaps found by the reviews, details held | Quality & Trust | – | Private note, not filed in public text |

**Not blocking:** every row has a frontend fallback (the "until then" column in §7.1). The frontend can ship release 1 with only #1559 deployed.

**Backend before frontend (DR-028).** Where a fallback would be misleading, the ticket waits: the Nepal address waits for BA4 and the lost-phone note waits for BA2.

## 9. Security, privacy and validation

**The server is the only guard.** Every Settings write has a server check, and none is enforced only in the client [verified, Quality & Trust].

| Area | Rule | Check |
| --- | --- | --- |
| Permissions | The UI hides what the server refuses, using the same `can()` rules (SS1b). A 403 shows the mapped message for its `code`. | A parity test per persona and write; a 403 spec per hidden control |
| Server messages | Never shown raw. Some include English, raw role names or "IEMIS" (`users.service.ts:1662`, `schools.service.ts:434`). Each `code` maps to an i18n string. | Unit test on the map; Nepali screenshots |
| Tenant boundary | Settings never sends a tenant ID. SS1 removes `/schools?tenantId=` (`tenant.service.ts:298`). | Route-shape tests |
| Privileged changes | Organization role change, disable, cancel invitation, school status, school delete, municipality delete, sign out everywhere and the two-step reset each have a confirmation that names the effect. Destructive ones need the name typed. Audit rows exist for people and role changes; the rest come with BA8. | Playwright per dialog; BA8 |
| Sessions | "Sign out" copy says sign-out takes effect within an hour, because issued access tokens live for 60 minutes. | Copy review |
| Personal data | Recent sign-ins show on your own page, with a line that admins can also see them, until BA22 settles it. The account ID is copied for support, never shown. Fixtures use made-up people and documentation IP ranges. Walk evidence masks the avatar email, IPs and account IDs. | Review per ticket |
| Stubs | The stub module logs the endpoint name only, never the payload. A production build fails if anything imports it: a fatal check in `scripts/build-deploy.sh` when `VERCEL_ENV=production`, after the existing "parked module leaked" check. | The build check itself |
| Exports | CSV exports use the existing `csvCell` (`packages/ui/src/csv.ts:10-18`). | Unit test |
| Uploads | Logos are PNG or JPEG only (BA20). The client checks type and size before asking for an upload link. | Unit test |
| Two-step for admins (D5) | Not set until all of these are true: BA2 and BA21 are live; a read-only Cognito check (CEO-approved) shows every active admin has two-step and every tenant has two admins; the recovery runbook has an identity check, exact steps, CEO approval per use and one rehearsal; a DR-026 exception is recorded for the platform-wide date; the date is at least 14 days after release 1. | Quality & Trust signs off the list |

**Privacy (Nepal's Individual Privacy Act 2018 applies to the pilot).**
- **Now:**
  - Each page that shows personal data says who else sees it and for how long.
  - People can ask support to see or correct their data.
  - Audit rows stop copying names and emails (with BA8).
- **Later, with the India and US archetypes:**
  - DPDP consent and breach notice.
  - A FERPA disclosure log.

## 10. Testing and QA

- **What seeded tests prove:** layout, copy, gating and payloads. They don't prove the server.
  - The e2e catch-all returns `200 {}` for anything unmocked (`e2e/fixtures/network.ts:37`). Hand-written mocks would have passed the #1540 500 and the stale `mfaEnabled`.
  - So mocks are parsed with shared-types, `strictApi` is on once a page's mocks are complete, and unmocked calls fail the spec.
- **Personas:** the 10 single-role personas plus three new ones: a teacher who is also a parent, a principal of two schools, and a GENERIC organization admin.
- **QA note per ticket:**
  - the ticket, `mocked` + the #694 preview, and the commit
  - each acceptance criterion PASS or FAIL, with its baseline, spec, parity row and rendered component
  - a masked screenshot from the preview
  - regressions, stubs, a verdict, and what was not tested and why
- **Live checks at each release:**
  1. The CEO's read-only walk as organization admin in the test school, with the network log (§7.3).
  2. With the CEO's approval, reversible writes only:
     - your own preferences and address, and Sign out others
     - a made-up person invited, removed and restored, with a role changed and changed back
     - a branding colour changed and changed back
  3. Never a school year, a status change, a delete, a locked field or the founder's own two-step.
- **Not verified live:** the principal, teacher and parent views, until test accounts exist (#826, Q7).

## 11. Conflicts with Active DRs and preferences

| # | Conflict | Proposal |
| --- | --- | --- |
| C1 | **DR-015** (every PR opens with base `main`) and **DR-009** (only the CEO merges). Ticket PRs target the tracking branch, and the build session merges them there. | Amend DR-015 and record a standing CEO authorization: agents may merge ticket PRs into a declared epic tracking branch whose own PR has base `main`. Only the CEO merges to `main`. (Q3) |
| C2 | **DR-028** (backend first) and **P-003** (honest UI). | Stubs live only on the tracking branch. A production build fails if anything imports the stub module. Where a fallback would mislead, the ticket waits for its backend item (§8). |
| C3 | **DR-026** (flags one at a time, internal tenant first). The admin two-step date is one setting for every tenant. | Record a DR-026 exception for D5, with the preconditions in §9. (Q5) |
| C4 | **DR-P03** (proposed: no new build until pilot finance is correct and CI exists). | Not a new product, and the frontend runs in cloud sessions. The real contention is CEO approvals and backend capacity, so release 1 waits for pilot finance (Q1) and backend items rank below Queue items 1, 2 and 4. |
| C5 | **DR-019** (soft delete). A school still setting up is removed for good; deleting a municipality sets a status, not `isActive`. | BA11 and BA9. Until then, the dialogs say exactly what happens. |
| C6 | **DR-003** (regional settings only at the organization). The wizard offers a per-school time zone, and school records can hold time zone and locale. | SS14 removes it from the wizard; BA18 closes it on the server. |
| C7 | **DR-004, DR-005, DR-024, P-009.** The wizard shows Ed-Fi field names and "IEMIS"; the school page has an IEMIS chip. | SS14 and SS8b use generic labels ("Government school ID") and keep Ed-Fi at the reporting boundary. |
| C8 | **P-007** (one module at a time, shipped fully). One merge of 18 tickets is a large release with no CI. | Three releases from the same tracking branch (Q2). |

## 12. Risks

| Risk | Likelihood | Effect | Mitigation |
| --- | --- | --- | --- |
| A principal or a new organization opens a year with the wrong currency or calendar | Medium (new and GENERIC organizations; PABSON defaults are right) | Wrong regional settings for good; a CEO-approved production fix | BA19; the warning in both places (SS8c); BA3 runbook |
| Admin two-step lockout once D5 is set | Medium without the preconditions | An organization with no admin | §9 preconditions; BA21; the refusal message (SS5) |
| A release breaks the pilot's daily screens (shell, switcher, language) | Medium | Pilot staff blocked | Three releases; Saturday merges; walk with a network log; rollback noted |
| The tracking branch drifts from `main` | High | Conflicts at release | Merge `main` before each walk; pause other UI merges |
| Seeded tests pass against mocks the server would reject | Medium | Broken page in production | Mocks parsed with shared-types; `strictApi`; live admin walk |
| Wrong Nepal label for the local authority | Low after N1 | Schools filed under the wrong body | N1 confirmed with the pilot before SS7 |
| Totals wrong above 500 accounts or 50 schools | Low today (pilot is small) | Misleading counts | "—" until BA14 and BA15 |
| A pilot user's language resets to English at release 1 | Medium | Confusion | Device choice wins until the server holds a saved choice (§4); a spec for it |

## 13. Reviews

Four independent reviews were run on revision 1 on 27 Nov. Each reviewer worked from its HQ charter, read the code and boards itself, and was told not to trust the proposal.

| Reviewer | Verdict on revision 1 | What they found that changed the proposal |
| --- | --- | --- |
| Product & Design | Not ready (one revision) | The new-school wizard carries the very defects §2 lists; regional settings lock before anyone checks them; saving the language didn't fix applying it; "This school" behaved two ways; the boards contradicted the rules; false copy; one principal surface not named. Recommended Municipality (N1), hiding Organization from principals (N2), Cancel invitation (N3), and school-only branding (N5). |
| Engineering | Ready with changes | The server's pre-filled US preferences; lists and counts that break above 500 people or 50 schools; DR-009 missed; SS8 too big; existing parts to reuse; BA4 should reuse existing address fields; how to enforce C2 with no CI; N4 needs no change (the staff export already has a begin date). |
| Quality & Trust | Ready with changes for the UI; D5 and BA2 not ready | Gaps in audit coverage; D5 lockouts for promoted, reinvited and reset admins; false Security copy; server messages shown raw; admins can see anyone's IPs; drop SVG logos; a test strategy and live-check plan; privacy duties now and later; held security items. |
| Business | Ready with changes | A release gate tied to pilot finance and test accounts; D5 lockout risk; a second path to the lock (Academics › Calendar) and no support owner for unlocks; the CEO-time estimate was too low; the second-school claim overstated; tier limits that would break multi-school organizations if ever enforced; success measures; scope cuts. |

**Not adopted, and why:**
- **"Update the boards first" (Product).** The rules win, and §6.1 lists every exception. Redrawing 11 boards costs a day and adds no information. The boards can be refreshed after release 1.
- **"Defer SS2, SS3, SS7, SS9, SS10 and SS12 if capacity is halved" (Business).** Capacity isn't halved, and these run in cloud sessions. The cut list is kept as Option C in §15.

## 14. Decisions

**Already decided by the CEO (27 Nov), with two proposed amendments:**

| # | Decision | Amendment proposed |
| --- | --- | --- |
| D1 | One people list; User Assignments redirects to Users & access | – |
| D2 | Sidebar names, grouped You, This school, Organization | – |
| D3 | IEMIS appears as "Government reporting" in the roles table | – |
| D4 | Notifications ship behind a flag, off, until delivery exists | – |
| D5 | Two-step required for organization admins | Not "two weeks after SS5". Set the date only when the §9 preconditions hold (Q5) |
| D6 | Nepal address mapped onto today's fields until BA4 | Replace it: ship BA4 first, and SS3 waits (Q10). Packing ward and district into `street2` would need a migration later. |

**For the CEO:**

| # | Question | Recommendation and default |
| --- | --- | --- |
| Q1 | Hold release 1 until the pilot finance items are closed (#895 → FIN-AG.4 → #905, #507)? | Yes |
| Q2 | Three releases from the tracking branch, instead of one merge? | Three. Default if no answer: one, as first asked |
| Q3 | May agents merge ticket PRs into `epic/settings-shell` (C1)? | Yes, recorded as a DR-015 amendment |
| Q4 | Before the regional lock, only organization admins may open a school year (BA19)? | Yes |
| Q5 | Accept the platform-wide admin two-step date as a DR-026 exception, set only when §9's preconditions hold? | Yes; no date is set until then |
| Q6 | May one admin reset another admin's two-step (BA2), with step-up, audit and a 24-hour grace? | Yes |
| Q7 | Approve Principal and Teacher test accounts in the test school (#826)? | Yes, needed to verify releases 2 and 3 |
| Q8 | Seeded tier limits (BASIC: 1 school, 50 users) are placeholders, never enforced or shown in V1 until pricing exists? | Yes, as a new DR |
| Q9 | Which support contact does "Only EdForge support can change them" name? | No default; CEO to name it |
| Q10 | Replace D6: ship BA4 before the Nepal address? | Yes |

**For the directors (inside their charters):**

| # | Decision | Owner | Recommendation |
| --- | --- | --- | --- |
| N1 | PABSON label for the local education agency | Product & Design | Municipality (पालिका), confirmed with the pilot before SS7. No tenant-chosen label. |
| N2 | Who sees the Organization page | Product & Design | Admins only. Principals see district and authority read-only on the school page, and their people activity under This school. |
| N3 | "Delete" on a person | Product & Design | "Cancel invitation" for invited and expired accounts; Disable only for active people |
| N4 | A begin date on role assignments | Engineering | No change: the Ed-Fi staff export already maps the staff assignment's begin date |
| N5 | Which branding is edited where | Product & Design | Branding edits school document branding. No editor for the workspace logo and colours. Organization name read-only. Tenant sign-in branding unchanged. |
| N6 | BA1 approach | Engineering | Engineering chooses between read-on-read and the post-auth write |
| N7 | Profile photos in V1 | Product & Design | Defer BA5; generated avatars stay |
| E1 | Calendar rebuild: admin only on screen, but the server allows `scheduling:create` | Engineering with Product | Decide one rule; SS1b and the server follow it |

## 15. Review request

```
REVIEW REQUEST
- ID: RR-ENG-20261127-1
- To: Chief of Staff · From: Engineering specialist (Wave 4 design session)
- Type: Decision
- Priority: P1 this week
- Ask (one sentence): Approve the revised Settings and Shell build (18 frontend tickets, 3
  releases, 24 backend items) and route Q1–Q10 to the CEO and N1–N7, E1 to the directors.
- Options:
  A. Approve as revised: build now in cloud sessions; release 1 after pilot finance closes;
     three releases. Cost: about 6–8 CEO hours over 3–5 weeks.
  B. Approve as revised, but one merge of everything (as first asked). Fewer walks, larger
     blast radius with no CI.
  C. Build only the high-value subset now (SS0, SS1, SS1b, SS4, SS5, SS6, SS11, SS13, the SS8c
     warning) and defer the rest. Fastest fix for language, regional settings and the
     duplicate people list; leaves the US address, labels and the wizard as they are.
- Recommendation and why: A. Pilot finance comes first (Queue items 1, 2 and 4); no CI and a
  live pilot argue for smaller releases (P-007); build work costs no CEO time until the walks
  (DR-013); every unbuilt backend item has an honest fallback (DR-028, P-003).
- Default if no answer by 2026-12-04: the cloud build starts on Option A's tickets; nothing
  merges to main (red line); D5 stays unset.
- Evidence: this proposal (§5 rules with file:line; §13 reviews); tracking PR
  shoaibrain/edforge-saas-frontend#694 (draft); backend asks shoaibrain/edforge#1569
  (acknowledged 27 Nov, nothing started); canvas and plan links below.
- Not verified: whether production sets the admin two-step date; whether every pilot admin
  has two-step; live principal, teacher and parent views; the Nepal local-authority claim;
  the school-status Ed-Fi mapping; whether the school override path is reachable; the
  Vercel rollback path; all size and time estimates.
- Brain check: predicted CEO verdict: approve A, answer Q1–Q10 mostly as recommended; it
  rests on DR-010, DR-028, P-003 and P-007, and on the CEO's own "one tracking PR" ask (Q2).
```

**After approval:** the implementation plan on `epic/settings-shell` is updated to match this revision. The starter prompt changes to the 18-ticket, three-release plan. The new backend items are filed on #1569. Only then does the build session start.

## 16. Success measures (60 days after each release)

| Measure | Baseline | Target |
| --- | --- | --- |
| Invitations that expire unused | 24 of 63 in the test school | Under 10% of new invitations |
| Organization admins with two-step on | Unknown (needs BA1) | Every pilot admin before the D5 date; no D5 lockouts |
| Manual production edits for Settings (unlocks, role fixes, admin recovery) | Not recorded; start a support log now | None |
| Days from a new school created to Active | Not measured | 5 working days or fewer for PABSON, from school audit rows |
| Pilot users on Nepali whose choice is saved on the server (after #1540) | – | 90% or more |

## Links

- Canvas (11 boards): https://claude.ai/artifact/Hxa1qQ7gpg1PXgoTbF4UUR
- System design doc: https://claude.ai/artifact/3uMAfioU289BTgGZHrCDaG
- Implementation plan (approved 27 Nov; to be updated after this review): https://claude.ai/artifact/9aNUbxicc35MXjnwJZZCA1, and `docs/design/wave-4/specs/settings-shell-implementation-plan.md` on `epic/settings-shell`
- What ships today: `docs/design/wave-4/specs/settings-shell-code-facts.md`
- Tracking PR: shoaibrain/edforge-saas-frontend#694 (draft, base `main`)
- Backend asks: shoaibrain/edforge#1569 (acknowledged 27 Nov; nothing started)
