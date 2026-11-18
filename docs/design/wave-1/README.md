# Wave 1 design handoff

This folder is the record of the UI and UX redesign done in Wave 1 (November 2026). It contains every canvas the owner approved, exported to static HTML, along with the plan and rules doc behind each one, the design system, and the process. Wave 2 redesigns the rest of the product using the same language and the same way of working. Read this file first, then open [index.html](index.html).

## How to view

The boards are plain HTML and CSS with no build step. Clone the repo and open `docs/design/wave-1/index.html` in a browser, or serve the folder:

```bash
npx serve docs/design/wave-1
```

GitHub shows the HTML as source; the Markdown specs render fine there. The pages load Inter from Google Fonts, and the design-system gallery loads lucide icons from unpkg. Everything else is local.

| Folder | What it is |
| --- | --- |
| [index.html](index.html) | Every module with its status, routes, PRs, boards and specs |
| [design-system/](design-system/index.html) | The rules ([README](design-system/README.md)), tokens ([tokens.md](design-system/tokens.md), [tokens.css](design-system/tokens.css), [tokens.json](design-system/tokens.json)), component READMEs, logos, and a gallery of every component in Daylight and Dusk |
| `courses-create-edit/` … `students/` | One folder per approved canvas. `index.html` lists the boards and the canvas notes; each board is one screen as approved |
| [specs/](specs/) | The plan and rules docs, as approved, in Markdown |

The boards are frozen at approval. Production is the source of truth for behaviour. Where a board and the shipped page differ, a later owner comment or a preview fix changed it, and the PR says why.

## State at handoff (2026-11-18)

- **Everything shipped in Wave 1 lives on the epic branch** `theme/s1/P1-tokens`, which goes to `main` as [frontend #526](https://github.com/shoaibrain/edforge-saas-frontend/pull/526). Ticket PRs merged into that branch, and nothing reached production until #526 merged.
- **Students** is the last module. Its stacked PRs, [#563](https://github.com/shoaibrain/edforge-saas-frontend/pull/563) to [#572](https://github.com/shoaibrain/edforge-saas-frontend/pull/572), merge into the epic in order before #526 merges.
- **Backend work is requested, not built.** The owner accepted shipping #526 to production with the open backend requests listed below. A control whose endpoint does not exist yet shows the "waiting on the backend" toast. Wave 2 works the same way: design and ship the frontend, file what the backend lacks, and stub it.
- **No backend changes or deploys come from UI work.** Backend needs go to `shoaibrain/edforge` as GitHub issues, after checking `origin/main` to confirm the gap is real. The backend team builds them.

## The design language

Everything follows one rule: **keep the structure, change the colour.** The full rules are in [design-system/README.md](design-system/README.md). In short:

- **Same token names as production** (`background-*`, `text-*`, `border-*`, `action-*`, `state-*`, `accent-*`, `--shell-*`), new values. Production stores them as `R G B` triplets in `packages/theme/src/base.css`. Use semantic tokens only; never hex, `rgba()`, Coolors classes or default Tailwind palette colours.
- **Daylight (light):** a mint shell frame (#e6f0e0), white content pane and cards, paper panels (#f3faef), deep green-teal ink. **Dusk (dark):** green-teal surfaces (#141d1b canvas), soft off-white text, soft state tints instead of neon. Every new colour pair is checked in both themes.
- **Brand teal** `action-primary-bg` #2b6f7a is the only primary-action colour.
- **The crayon box:** six hues (teal, orange, violet, gold, blue, red), each with a soft, crayon and ink step. The crayon step fills and marks; the ink step carries text and icons. In light, the orange and gold crayons are fill-only.
- **One hue per area:** Home and Analytics teal, People orange, Academics violet, Finance gold, Messages and attendance blue, Ed-Fi and platform red, Settings neutral ink.
- **Colour at rest.** StatBand chips, empty-state tiles, hero bands and nav pills take the crayon that matches their meaning. Red and gold *values* stay reserved for attention states.
- **States:** success uses teal soft and ink (never green against red), warning gold, danger red, info blue, neutral ink on tertiary. Every state also carries a word or icon, never colour alone.
- **Type:** Inter at production sizes. Outfit and Caveat are for brand moments only (sign-in, landing), never inside operator pages. Use Noto Sans Devanagari for Nepali.
- **Dates:** BS first, with AD beneath or beside it. Use the shared converter in `@aibrains/shared-types` and never write a second one. "Today" is the school's calendar day in its own time zone.
- **Copy:** short, domain words (classroom, guardian, term, marks), saying what happens ("Attendance and marks stay on the record"). Never mix money formats on one screen. No emoji except the home greeting's wave.

## How Wave 1 worked, per page or module

1. **Look at production first.** Walk the live page on the Vercel preview with the test tenant (Scoggins), read the code from route to component, and list what is wrong: wrong counts, dead buttons, silent failures, unlabeled numbers. Each spec opens with this list.
2. **Design on a canvas** using production structure, real data and the design system. Show every state that matters: empty, error, read-only, loading, a long name, and the second theme.
3. **Owner comments, then revise** until approved. An independent design review sometimes ran before approval; its changes are marked on the canvas notes.
4. **Write the plan and rules doc** (the files in `specs/`). It covers what exists today, data sources and one definition per number, tickets with "done when" criteria, the backend requests, bugs fixed on the way, risks, and open questions.
5. **File the backend requests** as issues on `shoaibrain/edforge`, one per coherent contract. Shape each one as an endpoint plus fields plus the reason it is needed.
6. **Build ticket by ticket:** one branch per ticket, cut from the epic (or from the previous ticket when stacked), one PR each into the epic. Shared rules and data hooks go first (the "0" ticket, for example S0 or K0), then one page or tab per ticket, then a cleanup ticket that deletes what was replaced and adds redirects for old routes.
7. **Check each PR on its own Vercel preview** with live data, signed in by the owner, before asking to merge. Never save or change data on a preview: it is live tenant data. Fix what the preview shows in a follow-up PR on the same stack.

## Building blocks to reuse

Reuse these before making new ones. Paths are on the epic branch.

| Need | Use |
| --- | --- |
| Guided create and edit pages (numbered sections and a live summary rail of checks) | `packages/ui/src/components/guided-form/`: `GuidedFormLayout`, `FormStep`, `SummaryRail`, `CheckList`, `ErrorSummary`, `OptionCardGroup`, `ChipMultiSelect`, `ChangeDiff`, `WeekGrid`, `LockedValue` |
| One hero band per tab (year strip, segments, attention flags that filter the page) | `apps/academics/src/components/school/Pulse.tsx`: `PulseBand`, `PulseSection`, `StackBar`, `Flag` |
| Year, today and seats | `YearChip.tsx`, `Chips.tsx` (`TodayChip`, `SeatMeter`) |
| Small charts with accessible labels | `Charts.tsx`: `PercentBars`, `LetterColumns`, `ScatterPlot`, `TrendLine`, `DotRows` |
| Card view and grouped list view, a selection bar, and a quick-look panel beside the list (`?sel=`) | `components/school/classrooms/` (`ClassroomsTab`, `ClassroomsList`, `QuickLook`) and `components/school/curriculum/` (same shape) |
| Numbers with one definition (policy pass mark and letters, school day, BS months, attendance rates, marks, seats) | `apps/academics/src/lib/school/*.ts`, pure functions with unit tests |
| A control whose endpoint does not exist yet | `backendPending(feature, endpoints)` in `apps/academics/src/lib/backend-pending.ts`. It logs to the console and shows one toast. Add the endpoint to the `PendingEndpoint` union; `grep backendPending(` finds everything to wire later |
| URL state for tabs, filters, views and panels | TanStack Router `validateSearch` (see `lib/school/*-search.ts`); numbers are accepted as strings |

## Rules the owner set during Wave 1

- **Never put inline "waits on the backend" text on a page.** Unbuilt work goes behind the `backendPending` toast.
- **No archetype-specific terms in generic UI.** Write "Export", "Reporting ID" and "Enrollment census", never IEMIS or "Govt."; the platform picks the format from the school's archetype. Branch on `archetype`, never on country.
- **School-first grades.** A school's own grade labels (PG, NUR, LKG…) are the design. The canonical projection (ECD, PPC) happens only at reporting time.
- **Remove optional UI the server does not require**, and don't mark fields "optional" when the schema requires them.
- **Every number has one definition** from the school's own policies (pass mark, letter scale, attendance thresholds), time zone and calendar. Blanks are left out of averages. Never mix seats and students.
- **Every string in English and Nepali.** Parity tests enforce this.
- **Use `@edforge/ui` controls** (Select, Input, Checkbox, RadioGroup, DateInput, Button, Tabs), never native ones. The design-system ESLint rules (`packages/config/eslint-design-system.js`) block hard-coded colours, arbitrary Tailwind values, local form styles and native selects. Don't use `text-white`; use the `-fg` token.
- **Accessibility as drawn:** keyboard paths, one tab stop per grid, named tiles and cells, focus returned when a panel closes, `role=alert` error summaries, 4.5:1 for text and 3:1 for borders in both themes.
- **Mobile layouts are out of scope** for redesign sprints. They get their own sprint; desktop must still not overflow at 1440px.
- **Trace the route to the component before editing.** A file named like the page is not proof it renders there.

## Gates per PR

Run these locally (GitHub Actions is billing-blocked, so CI does not run):

```bash
pnpm typecheck
```

```bash
pnpm lint
```

```bash
pnpm lint:test-collection
```

```bash
pnpm exec vitest run
```

```bash
pnpm --filter @edforge/academics build
```

Run the build for every app you touch: it catches Module Federation breaks that typecheck misses, and the exposes (`./StudentsModule`, `./EnrollmentModule`, `./AcademicsModule`) must keep working. Don't run full-fleet e2e locally.

## Open backend requests

All of these are open on `shoaibrain/edforge`. Pages ship before them with stubs.

| Area | Issues |
| --- | --- |
| Courses (Platform Core) | [#1164](https://github.com/shoaibrain/edforge/issues/1164) course rule codes and helpers · [#1180](https://github.com/shoaibrain/edforge/issues/1180) course integrity rules and rule endpoints |
| Classroom | [#1246](https://github.com/shoaibrain/edforge/issues/1246) roster integrity, batch enroll, move, drop reason, roster PDF, close and reopen · [#1252](https://github.com/shoaibrain/edforge/issues/1252) Progress, Classwork and Overview: teacher writes, attendance range, assessment edits, term reopen |
| School-wide classrooms | [#1247](https://github.com/shoaibrain/edforge/issues/1247) attendance overview by year and policy · [#1248](https://github.com/shoaibrain/edforge/issues/1248) complete grade reads and a policy-correct summary · [#1249](https://github.com/shoaibrain/edforge/issues/1249) grading policy saves every field · [#1250](https://github.com/shoaibrain/edforge/issues/1250) monthly report by school-calendar month · [#1251](https://github.com/shoaibrain/edforge/issues/1251) message teachers and guardians |
| Curriculum | [#1253](https://github.com/shoaibrain/edforge/issues/1253) course list filters and usage · [#1254](https://github.com/shoaibrain/edforge/issues/1254) activate/deactivate, requirement, credit hours, archive · [#1255](https://github.com/shoaibrain/edforge/issues/1255) standards and alignment · [#1256](https://github.com/shoaibrain/edforge/issues/1256) grade-level rules from the archetype |
| Students | [#1257](https://github.com/shoaibrain/edforge/issues/1257) list total, sort, guardian search, attendance · [#1258](https://github.com/shoaibrain/edforge/issues/1258) returning students and duplicates · [#1259](https://github.com/shoaibrain/edforge/issues/1259) admit in one call · [#1260](https://github.com/shoaibrain/edforge/issues/1260) section, roll, boarder, transport, parents, documents · [#1261](https://github.com/shoaibrain/edforge/issues/1261) guardians and families · [#1262](https://github.com/shoaibrain/edforge/issues/1262) exit reasons and movements · [#1263](https://github.com/shoaibrain/edforge/issues/1263) generic import dry run |
| Reused | [#1207](https://github.com/shoaibrain/edforge/issues/1207) guardian list and search · [#1005](https://github.com/shoaibrain/edforge/issues/1005) masked duplicate check |

Before filing a new request, check whether one of these already covers it, and add to it rather than duplicating.

## What Wave 1 covered, and what is left for Wave 2

**Redesigned in Wave 1** (all under Academics): the theme and palette across the shell, the sidebar and shared components; Curriculum (Courses, Grade levels, Standards, Add and Edit course); school-wide Classrooms (Classrooms, Gradebook and Insights, Grading policies, Attendance, monthly report); the classroom page (Overview, Classwork, Progress, People, Add and Edit classroom); Students (roster, quick look, Families, Enrollments, Add student and Welcome, Import, Student reports).

**Not redesigned yet.** These pages take the new colours through tokens, but their structure and UX are still pre-Wave-1:

| App | Pages |
| --- | --- |
| Academics | Academics overview, Calendar, Exams (list and detail), Report card, Rostering, Teachers, the student profile (`/students/:studentId`; only its Family tab is linked from Wave 1), and course detail (`/curriculum/:courseId`, drawn on the Courses canvas; check it against production) |
| Finance | Overview, Accounts (list and student account), Agreements (list, detail, create), Invoices (list, detail, generate), Payments (list, record, receipt), Fee structures, Payment gateways |
| People | Overview, Staff list, Staff detail, New staff |
| Analytics | Overview, Dashboard, Comparisons, Custom |
| Shell | Home, Onboarding, Settings (organization, workspace, schools and their configuration, academic years, bell schedule, calendar, rooms, departments, people, RBAC and security, branding, notifications, integrations, billing, account, preferences, danger zone), parent portal (overview, attendance, grades, schedule, fee payment), student portal (home, attendance, grades, schedule) |
| Everywhere | Mobile layouts (their own sprint), and the components the design system lists under "Not covered yet": DataTable, Modal, Drawer, Select, Combobox, RadioGroup, Textarea, PageHeader, the invoice line-item panel, the billing-health charts, Avatar, BsDatePicker, the attendance charts |

The crayon sign-in page ([frontend #476](https://github.com/shoaibrain/edforge-saas-frontend/pull/476)) is a reference for brand moments and has not merged. The older notes in `docs/design-system/` predate the crayon palette. Where they disagree on colour, the Wave 1 design system here wins.

## Where to start a Wave 2 module

1. Pick one module from the table above, and walk it on a preview with the test tenant.
2. Read the closest Wave 1 spec as a template. For a tabbed list module, read [classrooms-module-implementation-plan.md](specs/classrooms-module-implementation-plan.md). For a guided create or edit page, read [course-create-edit-implementation-plan.md](specs/course-create-edit-implementation-plan.md). For a module with a roster and records, read [students-module-implementation-plan.md](specs/students-module-implementation-plan.md).
3. Design on a canvas against [design-system/](design-system/index.html), reusing the building blocks above, and get owner approval.
4. Write the plan, file the backend requests, then ship ticket by ticket into a Wave 2 epic branch cut from `main` once #526 has merged.
