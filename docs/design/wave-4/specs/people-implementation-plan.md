# People: implementation plan

2026-11-27 · approved and built (status below)

> The designs are claude.ai artifacts, not static boards in this repo. The **EdForge People redesign** canvas holds 7 interactive artboards, and the **EdForge Design System** holds the tokens, the brand book, the People rules (`people.md`) and the component cards (links in [../README.md](../README.md)). This file keeps what a reader of the code needs: what each ticket builds, where each figure comes from, which backend issue replaces which browser computation, and what is retired.

## Status

Built on `claude/wonderful-knuth-orl1hv` in both repositories, one commit per ticket:

| Ticket | State | Notes |
| --- | --- | --- |
| Backend: school leave | Done (edforge) | `GET /schools/:schoolId/leave?from&to&status`, GSI1 school partition, TenantAdmin or the school's principal/VP |
| Backend: staff attendance | Done (edforge) | `features.staffAttendance` (off by default) + `GET /schools/:id/staff-attendance`, `PUT …/:date` |
| P0 roster model, URL state | Done | `apps/people/src/lib/people` |
| P1 Staff | Done | |
| P2 Profile | Done | Overview, Work, Leave, Records, Access, History; old `?tab=` links map |
| P3 Add staff | Done | Replaces the wizard |
| P6 Lifecycle | Done | Status chips, Back to working, Rehire, Archive; bulk Give N logins in P1 |
| P4 Leave board, P5 Overview | Done | |
| P9 Staff attendance | Done | Switch in Settings › school › Attendance; sidebar item only while on |
| P7 Phone width | Partial | People lists turn into cards below 768px. The shell keeps its full sidebar on phones for every module; collapsing it is a shell task |
| P8 Clean-up, e2e | Done | Wizard, drawer, table, bulk delete and unused hooks removed; People e2e rewritten (14 specs) |

Already on the server, so no asks: rehire and back to working (`TRANSITIONS`), turning the login off when someone leaves (`disable_login`, unless another grant such as Parent remains, which is why "left, still signs in" can still happen), emergency contacts, `mfaEnabled`. Record leave is a create plus an approval. Leave balances stay unbuilt until a leave policy exists. Licence expiry is not a requirement yet.

Before deploying: the identity changes ride `tenant-template-stack-basic` (code) and `shared-infra-stack` (the three new API routes); `@aibrains/shared-types` gains the attendance schemas and `features.staffAttendance` (publish and bump consumers when the frontend switches from its local types in `lib/people/types.ts`).

## Scope

People is **staff only**: everyone who works at the school. Students, guardians and families stay in Academics › Students; People links there and never duplicates them. Area hue: `crayon-orange` (`area-people-*`). Interaction colour stays teal, as in Finance and Academics.

## Tickets (frontend)

| Ticket | What | Route · main files |
| --- | --- | --- |
| P0 | `lib/people/` (pure: readiness, today state, leave-day maths on BS dates, counts) and URL state validators (`sel`, `chip`, `flag`, `view`, `tab`, `day`, `month`) with tests | `apps/people/src/lib/people/*` |
| P1 | Staff list on the page kit: PeopleBand (Working today · Logins · To do Flags), toolbar (SearchPill, PillSelect role/login, sort, List/Cards), chips that add up, key row, list card, compact `?sel=` StaffQuickLook (380px), selection dock | `/people/staff` · `routes/staff.tsx` → `components/staff-list/{StaffBand,StaffToolbar,StaffList,StaffCards,StaffQuickLook}.tsx` |
| P2 | Profile header (area-tinted, readiness strip) and URL tabs `?tab=` Overview · Work · Leave · Records · Access · History (Credentials + Trainings merge into Records; Security becomes Access) | `/people/staff/$staffId` · split `routes/staff/detail.tsx` (1,651 lines) into `components/profile/*` |
| P3 | Add staff as a task page: Who → Job (ChoiceChips over `staffRoleSchema`, plus a free-text job title) → Contact (with emergency contact) → Login (Send now / Not now, and "Signs in as" over `abacSchoolRoleSchema`), "What gets made" rail, duplicate check, classrooms default **Later**, bottom dock | `/people/staff/new` · replaces `components/staff/wizard/*` |
| P4 | Leave board: DayStrip of the BS month (half days as half squares), requests list with inline Approve, Review for conflicts and Undo, request quick look with exam-day and cover checks, Record leave in the quick-look slot | `/people/leave` (new route) · `components/leave/*` |
| P5 | Overview: band, Needs you, Teaching load, Who works here, Coming up, rail (Away today, Logins, Latest) | `/people` · `routes/overview.tsx` |
| P6 | Lifecycle dialogs on `PreviewApply` (change status as ChoiceChips in two groups, back to working, rehire, give login, archive), bulk "Give N logins" from the selection dock | existing `ArchiveStaffDialog`, `EmploymentStatusDialog`, `GiveLoginDialog` restyled |
| P7 | Phone width (< 768px): cards, bottom tab bar, band tiles, Filters pill. People only, but written so the shell can adopt it (live today the shell keeps its sidebar on phones) | `layouts/`, `index.css` |
| P8 | Clean-up: delete `ModuleOverviewPage.tsx` (unused), `components/ui/{Modal,Dropdown,Skeleton,Tooltip}`, the custom `StaffDrawer`, the legacy alias classes in `apps/people/src/index.css`, hex colours in `overview.tsx` and `CreateUserModal.tsx`; replace `toLocaleDateString('en-US')` with `SchoolDate` (BS first, AD beneath); e2e for the new routes | — |

Order: P0 → P1 → P2 → P3 → P6 → P5 → P4 (needs backend) → P7 → P8. Each ticket ships behind the module's existing route, so there is no flag and no dual UI.

## One meaning per figure

| Figure | Definition | Computed from |
| --- | --- | --- |
| On staff | Staff whose employment is active, on leave or suspended (not resigned, retired, let go or archived) at the active school | `GET /staff` (school-scoped) → `lib/people/counts` |
| Working today | On staff, minus approved leave covering today (school time zone), minus suspended | `/staff` + leave per person (**until** the school-wide leave endpoint lands) |
| Away today | Approved leave covering today; unanswered requests are not counted | as above |
| Logins | `accessStatus`: active → Signs in, invited → Invited (with when the link stops working), none → No login, disabled → Login off | `/staff` `accessStatus`; invite expiry from `GET /users/{id}/invitations` |
| Can't sign in | No login + invited but never signed in + login off, among people on staff | as above |
| Left, still signs in | Resigned, retired or let go, and `accessStatus === 'active'`. Always first in Needs you | `/staff?status=left` + `accessStatus` |
| Set up to work | People on staff with every readiness fact done | readiness below |
| Set up (readiness) | Record (staff ID + phone + date of birth) · Job (an active school assignment) · Login (`accessStatus === 'active'`) · Classrooms (teachers only: at least one section this year) | `/staff`, `/staff/{id}/assignments`, Academics sections by teacher |
| Teaching load | Classrooms per teacher this year, bucketed None · 1–2 · 3–4 · 5–6 · 7+ | Academics sections (teacher of record + co-teachers) |
| Licences end soon | Credentials with `expirationDate` within 30 days | `GET /credentials/expiring` |
| Latest | People audit events, newest first | `GET /audit/people` |
| Leave this year | Approved leave days by type in the academic year, Saturdays and school holidays excluded | `/staff/{id}/leave` |

## Backend asks (shoaibrain/edforge)

| Ask | Why | Until then |
| --- | --- | --- |
| `GET /schools/{schoolId}/leave?from&to&status` | Leave board, Away today and Overview without one call per person | Fan out `/staff/{id}/leave` for working staff (≤ 60) and mark the board `needs backend` |
| Leave policy per school (allowance by type, archetype defaults) | "Days left" | Show days taken only, marked `needs policy` |
| Archetype leave labels | PABSON shows Casual, Sick, Annual, Maternity, Paternity, Mourning, Training, Unpaid; never jury duty, military, FMLA | Map in `lib/people/leave-types.ts` keyed by archetype |
| Timetable: periods per teacher, cover for a day | Cover lines, periods a week | Hidden behind `needs backend` |
| Staff `phone`, `dateOfBirth` on the list DTO | Readiness without opening each record | Readiness shows Record as unknown (neutral) for list rows |
| Leave balances route (the schema exists, no route serves it) | Days left on the profile and quick look | Days taken only |
| Record leave on someone's behalf (`POST /staff/{id}/leave` by an approver, status approved) | Record leave on the Leave board | Button marked `needs backend` |
| Turn the login off when a person leaves | Nobody who left can still sign in | "Left, still signs in" flag in Needs you |
| Rehire (Left → Working, same `staffUniqueId`, new start date) | Rehire dialog | Hidden on Left profiles |
| Staff import (CSV) | First-run empty state | Button hidden until the endpoint exists |

Already on the server, so not asks: emergency contacts (`emergencyContacts` on the staff record) and 2-step status (`mfaEnabled` per user). Logins are sent now or not at all; there is no scheduled invite, and the design doesn't offer one.

## Two role lists

| Job (`staffRoleSchema`, staff record) | Suggested sign-in role (`abacSchoolRoleSchema`, membership) |
| --- | --- |
| teacher, substitute | Teacher |
| principal | Principal |
| vice_principal | VicePrincipal |
| counselor | Counselor |
| nurse | Nurse |
| admin_staff, it_staff, contractor, librarian, support_staff | Staff (Accountant is picked by hand) |

The suggestion is a default only; the operator can change it in Add staff › Login or Profile › Access. What each sign-in role can do stays in Settings › Roles.

## Owner decisions (from the review on the canvas)

- Staff only; students and guardians stay in Academics.
- The word is **Leave** (not "Time off").
- Buttons and links say what happens: verb first, two or three words, no arrows.
- Classrooms are assigned **later** by default; Add staff never requires them.
- Jobs are picked with ChoiceChips in four families; subjects carry their own icon and hue. Job and sign-in role are separate lists and never merged.
- One icon scale: 18 / 16 / 24, glyph ≈ 55% of its tile.
- No decorative colour (no gradient stripes); colour always means a state, an area or a type.
- The quick look stays short: today, three stats, the set-up strip, only what is missing, one action row. Details live on the profile.
- Tonal buttons: teal opens, red changes or ends (always through a preview), blue messages or exports.

## Open questions

- Licence expiry: not a requirement yet; the Records tab keeps licences, nothing warns on expiry.
- Staff attendance: built, off by default; a school admin turns it on per school.

## Verification per ticket

`pnpm turbo typecheck && pnpm turbo lint && pnpm vitest run`, then `PLAYWRIGHT_START_SERVER=1 pnpm test:e2e:smoke`, then a render check in the browser against the canvas artboard (route → component trace first, per `CLAUDE.md`).
