# EdForge application north star

**Status:** seven core decisions approved by the owner on 12 December 2026; metric inventory and scale prototype ready for owner review; epic lock pending metric reconciliation and authenticated phone evidence
**Pilot review:** `docs/design/pilot-readonly-review-2026-12-12.md`
**Mode:** Operate, with Read for receipts, reports, and document-like records
**Scope:** signed-out access, staff product, phone/tablet/desktop, Settings, calendar, and student/parent portal concepts
**Excluded:** retired marketing surfaces and AdminWeb

## 1. Visual authority and approval boundaries

This is a synthesis of the incumbent system, not a new visual world.

### Already binding

- Production semantic tokens and shared primitives.
- `docs/design-system/README.md`, `page-recipes.md`, `component-states.md`, and `header-zone-spec.md`.
- `docs/design/edforge-apple-hig-system.md`, except where explicitly superseded.
- The owner-approved phone direction in `docs/design/edforge-phone-experience.md` and `docs/design/mobile-prototypes/phone-shell/`.
- Existing accessibility, localization, reduced-motion, reduced-transparency, and request-budget requirements.

### Approved decisions and remaining implementation guidance

The owner approved all seven system decisions on 12 December 2026. The Wave-5 desktop/tablet adaptations in `docs/design/wave-5/` supply the clearest current picture of how the approved phone language should widen, but their detailed compositions remain implementation guidance rather than pixel mandates.

The 12-classroom decision is refined by the pilot review: it applies to a teacher's assigned-class presentation, not to a principal's school-wide overview. See §6.3 and the pilot review's persona-aware scale model.

The portal boards are concepts awaiting the P10/P7 work; they are not evidence of an approved or shipped portal redesign.

## 2. The north star in one sentence

> **One school day, one truth, one calm interface: EdForge shows each person what needs them now and lets them finish it with the least possible chrome.**

EdForge should feel like a well-made school operating surface, not a generic analytics dashboard and not a desktop application compressed onto a phone.

The experience has three levels of emphasis:

1. **Now:** the next meaningful decision or action.
2. **Context:** the minimum figures and schedule needed to make that decision.
3. **Depth:** records, setup, audit, reporting, and advanced operations revealed when asked for.

The visual ambition is precision and restraint. The product earns trust through familiar controls, consistent language, correct numbers, humane states, and exact responsive behavior—not through decoration.

## 3. Experience principles

### 3.1 Person before module

Home becomes **Today**, composed around the signed-in role:

- **Teacher:** up next, attendance, marks, your day, your students.
- **Principal:** classes not marked, absence, leave to decide, results to publish.
- **Accountant:** find a student, take a payment, collections, late accounts, receipts.
- **Organization admin:** cross-school and cross-module conditions that need a decision.

A teacher must not receive the admin dashboard with items hidden. Navigation and content are pure functions of persona, route, and permissions.

### 3.2 Decisions before dashboards

A figure earns its place only when it answers a question or leads to an action.

- Replace KPI-card grids with a small set of decision columns.
- Replace long alert stacks with quantified exception columns and deep links.
- Remove charts when a sentence or compact strip is clearer.
- Keep trends only where shape over time changes a decision.
- Every number has one definition, one denominator, and one owning surface.

### 3.3 One truth per figure

Phone, tablet, and desktop are different presentations of the same view-model, not independent calculations.

Examples from the Wave-5 contracts:

- **Owed** = this year's open invoices = not due + late.
- **Late** is aged 1–30, 31–60, and 60+ days; previous dues stay separate.
- **Attendance today** uses one sentence everywhere and shows no percentage until every enrolled student is marked.
- **At risk** means below 90% this term wherever it appears.
- **Classroom count, enrolled count, sign-in count, and ready-to-publish count** cannot vary by viewport or page.

### 3.4 Progressive disclosure, not permanent density

Show the decision metric and primary action first. Move technical identifiers, audit detail, secondary breakdowns, and setup behind a quick look, sheet, side panel, or disclosure.

Periodic setup and bulk work may remain richer on desktop. That is a deliberate viewport stance, not a reason to force every phone screen to expose every feature.

### 3.5 Configuration is not navigation

Daily places stay few. Setup lives in the account surface and Settings, or in the module that owns it.

- School year belongs to Academics.
- Fee structures and discount rules belong to Finance.
- School profile contains identity and settings rows, not another dashboard.
- A settings link opens the owning module rather than duplicating its workflow.

### 3.6 Evidence before change

Every visual change identifies the observed problem it closes. Every review records environment, route, viewport, theme, authentication state, and evidence type. A detector finding or a local mock screenshot alone is not a production UX verdict.

## 4. Visual language

### 4.1 Color

**Tint is for action and current position.** Primary buttons, links, selected controls, active tabs, and focus use the established tint roles.

**Status color is for status only.** Success, warning, danger, and info use semantic state tokens. Do not paint whole regions red or amber merely to create hierarchy.

**Crayon/domain color is categorical.** It may identify Academics, People, Finance, exams, fees, subjects, or Today cards in small icon chips, strips, and category marks. It does not turn every button or selection into a different hue.

**Neutral surfaces carry the product.** Light mode uses the warm green-gray grouped background with white or tonal cells. Dark mode uses green-black surfaces, not pure black, neon accents, or glow.

Intentional desktop domain treatments are not automatically drift. Where the approved phone contract requires one tint for selection and action, the phone rule wins.

### 4.2 Typography

- **Inter Variable / Inter** for staff headings, controls, body, labels, and data.
- **Noto Sans Devanagari** for Nepali, with layouts that tolerate longer text.
- **Fraunces** for intentional portal display moments, never staff form labels, table data, or buttons.
- **Geist / Geist Mono** for the established portal body and metadata language.
- **Outfit, Caveat, and Mukta** only in the incumbent signed-out experience.

Use a compact product type scale, not fluid marketing headings. Use tabular figures for operational numbers. NPR amounts use the established lakh/crore formatting rather than long decimal strings. BS dates lead; AD can support them.

### 4.3 The band, not a page of cards

The signature desktop/tablet summary is the **decision band**:

- One grouped surface for a related set of figures.
- Small semantic label and optional category icon.
- One strong figure and one short supporting line per column.
- Hairline separation rather than a card around every metric.
- An action link where the column represents a decision.
- An optional leading strip for classrooms, schools, staff faces, money, or dates.

Use the band for Today, module overviews, Schools, and list summaries. Do not turn every section into a floating card.

### 4.4 Cards where they mean something

Cards remain appropriate for:

- The phone Today deck: one focal card per role, with the next card peeking.
- Quick look beside or above a list.
- A focused record, receipt, or contained tool.
- Student/parent child and subject moments.

Avoid nested cards, card grids for every setting, and dark hero banners that disconnect a classroom or record from the rest of the system.

### 4.5 Glass is floating chrome, not a page treatment

Use glass for the approved phone dock, compact bars, and other floating controls where material communicates depth above content.

Glass requires:

- The semantic material and edge tokens.
- Restrained blur/saturation and the approved floating shadow.
- A solid fallback when backdrop filtering is unavailable.
- A reduced-transparency fallback.

Do not apply glass to tables, forms, every card, receipts, or printed documents.

### 4.6 Shape, spacing, and elevation

- Grouped lists use hairlines and shared row heights, not boxes around every row.
- Phone Today cards use the approved generous radius; operator controls remain quieter.
- Desktop uses thin borders and reserved elevation.
- Phone content is edge-to-edge with safe-area padding; tablet/desktop content sits in the established rounded shell canvas.
- White space is for grouping and reading order, not for large empty dashboard regions.

### 4.7 Iconography and motion

Icons are monochrome in navigation and categorical in small content chips. The curated signature icon spring is retained for short icon micro-motion with reduced-motion support.

Motion communicates state:

- Dock condenses on scroll down and returns on scroll up.
- Sheets enter and leave with the established short transitions.
- Save, validation, selection, and loading changes receive immediate feedback.
- Most transitions remain in the 150–250 ms range.

No orchestrated page-load sequences, decorative glow, large spring transitions, or animation that delays a task.

## 5. One product across widths

| Surface behavior | Phone portrait | Phone landscape | Tablet 768–1023 | Desktop ≥1024 |
| --- | --- | --- | --- | --- |
| Navigation | Glass dock, role places, account circle | Compact inline places; no bottom dock | 68px icon rail with the same places | 240px sidebar with the same places |
| Root title | Lean large title, collapsing to compact glass | Compact title | Page/breadcrumb title | Page/breadcrumb title |
| Records | Grouped/card rows, at most three useful fields | Compact rows or read-only week grid where specified | Table with fewer columns | Full table with intentional density |
| Summary | Focal card or disclosed summary | Compact band | Decision band | Decision band with a leading strip where useful |
| Primary action | In the pushed dock or sticky save bar | In the top bar | In the header or sticky save bar | In the header or sticky save bar |
| Overlay | Bottom sheet | Bottom sheet where appropriate | Popover for anchored cell edits; side panel for workflows | Menu/popover for local edits; side panel or full page for workflows |
| Record preview | Push the full record | Push or use the available width | Quick look in page flow | Quick look beside the list at 1280px+, in flow below |
| Bulk selection | None; use focused record actions | Limited, deliberate | Selection bar where needed | SelectionContextBar and bulk actions |
| Editing | Focused task, sheet, or linked read-only view for complex setup | Focused task | Side panel | Side panel or full-page workflow |
| Calendar | Agenda or one day | Read-only week | Week grid and anchored popovers | Month/resource matrix and lazy advanced editing |

Rules at every width:

- The same route, URL filter state, and underlying numbers survive a resize.
- The first meaningful row or action appears above the fold.
- Touch targets are at least 44px on phone and tablet.
- No sideways page scrolling, including English/Nepali and safe-area variants.
- Breadcrumbs replace the in-page back link on tablet/desktop; pushed primary actions move to the header.

## 6. Surface blueprints

### 6.1 Signed-out access

**Job:** sign in or recover access with confidence.

- Keep the current warm, human signed-out illustration and calm centered task hierarchy.
- One obvious form, visible labels, password visibility, recovery, and school-account help.
- Normal, hover, focus, disabled, loading, and error states must be visually distinct.
- No vendor jargon, tenant configuration, startup CTA, or marketing narrative in the sign-in task.
- Errors explain what the person can do next without leaking Cognito, stack, or exception details.

### 6.2 Today

**Phone:** a role-specific focal-card deck, Needs you, and Coming up/your day. One card has one message and one matching action. The next card peeks; the dock remains within thumb reach.

**Tablet/desktop:** Today widened, not the old widget grid:

1. A leading strip for classrooms, periods, payments, or schools according to role.
2. One decision band for attendance, money, sign-ins, exams, or leave.
3. Needs you rows, where each row corresponds to a real condition and navigation badge.
4. Coming up as a compact timeline/list.

Do not repeat module-owned fee, attendance, or staff charts on Home. A completed day has a calm done state, not a dashboard full of zeroes.

### 6.3 Academics overview

**Question:** which classes, students, and exams need action?

- Classroom strip: taken/not marked and meaningful absence state; each tile opens that classroom.
- Decision columns: Attendance, At risk, Exams, Students.
- Coming up from the calendar.
- Setup links for School year, Periods and bells, Grades and classes, and Rooms.
- Curriculum is a link from Academics, not a duplicate daily-navigation place.
- For a teacher's assigned classes, up to 12 compact tiles is the approved practical threshold; beyond that, use grouped rows and search.
- For principals and vice principals, do not draw a school-wide tile wall. Use school summary → grade groups → section states → classroom, with Needs-attention filters and backlog grouped By classroom by default and By date as a secondary view.
- For organization admins, drill Schools → one school → grades → sections; never present every section across the organization in one screen.
- Label attendance backlog units honestly: classroom-day instances are not unique classrooms.

See `docs/design/pilot-readonly-review-2026-12-12.md` §4 for the complete persona-aware scale model.

Avoid exam-ID alert grids, duplicate classroom attendance pages, and multiple definitions of “ready to publish.”

### 6.4 Finance overview

**Question:** who needs to pay, what needs checking, and what happened at the counter?

1. **Find a student to take a payment** is the first input.
2. A single money strip shows Collected, Not due, and Late by age, with Owed explicitly defined.
3. Decision columns: Late, Paid twice?, Never paid, Billed twice, each with a review action.
4. Collected by month beside Today at the counter; use a chart only when the monthly pattern is useful.
5. Agreements, Credit notes, and Fees billed twice are links, not extra navigation places.
6. Fee structures and Discount rules remain setup.

Previous dues are shown apart. Money uses readable NPR lakh/crore forms and consistent value-based denominators.

### 6.5 People overview

**Question:** who is working, away, waiting for leave, or unable to sign in?

- A staff-face/initials strip communicates presence and sign-in exceptions without remote avatar dependencies.
- Decision columns: Working today, Can't sign in, Leave to decide, Logins.
- Leave this week as a compact timeline.
- Teams as a short composition bar with real totals.
- Access administration links to its confirmed home; it is not duplicated as a second staff dashboard.

Avoid long repetitive Needs-you rows and technical HR status vocabulary where plain words work.

### 6.6 Schools hub

**Question:** which school needs attention, and how does the group compare?

Proposed shape on every width:

- Group identity and district summary.
- One small tile per school where the set is small.
- Group decision band: Students, Attendance, Fees paid, Needs you.
- One row per school with attendance, a restrained trend indicator, fees, and the most urgent condition.
- Needs-you-first ordering, then name.
- Organization and association settings open as links; they do not turn the hub into a settings form.

School fees must be Finance's figures for the same school and year. Module badges are hidden while the cross-school hub is active.

### 6.7 Lists, filters, and selection

Every operational list shares one data-view contract:

1. Title, one-line summary, and primary action.
2. Underlined record tabs with counts where multiple record types exist.
3. A compact summary band or disclosed summary.
4. Search, filter control, presets, and export where useful.
5. Table on wide screens; grouped card rows on phone.
6. Paging/loading language that distinguishes loaded rows from server totals.
7. Honest empty, loading, filtered-empty, and error states.

Default paging is 25 where the endpoint and current implementation allow it. Filter state lives in the URL and is shared by phone sheet and desktop controls. A flag filter does not leave the All preset selected.

On tablet/desktop, clicking a row opens **Quick look in the page**, not a modal over the list. The selected row keeps a tint indicator, secondary columns drop when space is needed, Esc closes, and focus returns to the row. The full profile is one further step.

On phone, a row pushes the record and there is no desktop-style bulk-selection toolbar.

### 6.8 Focused task screens

#### Roll call

- Everyone starts present to minimize taps.
- P / A / L remain visible as a 44px radio group on every width.
- Excused and Remote live behind one overflow control, subject to owner confirmation of the wording.
- Up to a normal class size, do not add search or filter chrome.
- Two columns on wide screens let the teacher see the class.
- A sticky save bar shows present/absent/late, saved/unsaved state, and one Save action.
- The phone dock yields to the focused task.

#### Marks entry

- One title naming the subject and task, with term/class and mark allocation as subtitle.
- Progress says `N of M entered` and how many remain.
- Inline fields validate in place and compute totals/grades as the teacher types.
- Absence/exempt shorthand is explained in plain language.
- Save remains unavailable for invalid input and the bar links directly to the field to fix.
- Draft persistence and connection state are visible.

#### Take a payment and receipts

- Search/find the student first.
- Show the balance and open charges in one clear model.
- Take payment in one sheet on phone and a focused counter workflow on desktop.
- Confirm with an accessible receipt that can be shared or printed.
- The receipt is a Read surface: document typography, tabular amounts, BS/AD date support, minimal brand chrome, no glass or dashboard widgets.

#### Registration and periodic setup

- Full-page guided workflows are appropriate on desktop.
- Phone uses focused steps, picker sheets, draft preservation, and read-only/link-out behavior for genuinely complex setup.
- Validation appears beside the field and in a concise review step; raw schema/Ed-Fi detail stays out of the primary flow unless requested.

### 6.9 Calendar, timetable, and year planner

- BS first, AD beside it; BS day is prominent and AD day supportive.
- Sunday–Friday week, with Saturday visible as day off.
- Phone shows Schedule/agenda or one day, never a squeezed month grid.
- Desktop month shows the grid, month figures, and selected-day detail in a side region.
- Landscape/tablet can show the week; desktop adds resource and exam matrices.
- Timetables are periods, not clock-hour scheduler widgets.
- Today uses a dark position marker; selection uses the tint outline; event categories use restrained semantic/category tints.
- Editing a day uses a sheet on phone and an anchored popover/side panel where appropriate on larger screens.
- Advanced drag/resource editing is a lazy desktop capability, never part of the phone startup bundle.
- School year has one home under Academics; Settings links to it.

### 6.10 Settings

Settings is a grouped list of choices, not another analytics dashboard.

Groups:

- **You:** profile, preferences, sign-in/security.
- **This school:** identity, attendance policy, branding, school-specific links.
- **Organization:** workspace, organization, access/roles where confirmed, activity log.

A school/profile page contains:

- Scope line naming which school the settings affect.
- A simple identity band with name, type, place, codes, and status.
- Grouped rows with description, current value/status, and chevron.
- Links to the owning module for year, grades, rooms, fees, and other setup.

Complex organization administration can be desktop-first with a clear phone read-only or link-out stance.

### 6.11 Student and parent portals — concept direction

Portals are person-centered, not smaller admin consoles.

**Parent:**

- One focal card per child; everything follows that child.
- Presence, schedule, results, upcoming events, and fees in plain language.
- Fees due has one obvious Pay action.
- Warmer Fraunces display moments are appropriate; controls remain familiar and legible.

**Student:**

- Now, later today, coming up, results, and attendance.
- Subject color appears as a small categorical cue, not decoration everywhere.
- A current class card may show room and progress through the period.
- No staff metrics, internal IDs, setup, or module administration.

Both use the same shell grammar and honest states as staff, with simpler role-specific places. These boards remain concepts until the P10/P7 review approves them.

## 7. State language

### Loading

Use skeletons shaped like the final content. Do not replace an entire page with a spinner or leave unexplained blank chart/card regions. Preserve layout dimensions to avoid jumps.

### Empty

Distinguish:

- **First use:** explain the value and the one next action.
- **No matching results:** say what does not match and offer Clear filters.
- **No data yet:** say what is missing and whether it arrives automatically or requires setup.
- **No permission:** explain who can help rather than pretending the feature does not exist.

### Error

Use operator language, preserve entered work, offer Retry or another recovery path, and put technical diagnostics behind a disclosure. Never make a raw JavaScript exception the primary message. Never show only “Hide Error.”

### Offline and constrained network

Show connection state near the task, keep drafts, make the last saved time clear, and avoid silently dropping input. Defer nonessential requests and remote-module downloads.

### Success

The condition should resolve in the underlying view rather than relying only on a toast. Toasts never cover the dock or sticky save action. Completed checklists remain legible.

### Disabled and permission-limited actions

Keep the action discoverable when it teaches the role model, and give a plain reason. Do not hide all advanced capability without explanation.

## 8. Language and localization

Use one glossary everywhere. The Wave-5 glossary is the current proposal to confirm:

- **Owed**, **Late**, **Previous dues**, **Paid so far**
- **Marked**, **Roll call not taken**, **Not marked**
- **Can't sign in**, **Away / On leave**
- **Classrooms**, **Student accounts**, **Take a payment**
- **To fix** for the shared exception column

Write one denominator per figure. Say what is ready—exams or report cards—not both under an ambiguous label. Avoid “Coming soon,” placeholder cards, helper paragraphs that restate the obvious, raw enum values, and test/tenant names in design artifacts.

English and Nepali ship together. BS month spelling has one source. Buttons and navigation must survive longer Devanagari labels without truncation becoming the only way to understand them.

## 9. Accessibility and performance floor

Every surface must demonstrate:

- WCAG AA text/state contrast in both themes.
- Visible keyboard focus and complete keyboard operation.
- 44 × 44px phone/tablet targets and 16px phone input text.
- Screen-reader names for icon-only controls and a way to learn icon-only navigation labels.
- Reduced motion and reduced transparency.
- No horizontal page scroll at documented phone sizes, including Nepali.
- Initials instead of remote avatar dependencies.
- Lazy route chunks and advanced editors; no calendar/editor weight on Today startup.
- Documented request and bundle budgets for phone workflows.

## 10. Anti-goals

EdForge should not become:

- A grid of KPI cards repeated on every page.
- A collection of nested cards and alert stacks.
- A glassmorphism theme applied to forms, tables, and documents.
- A generic AI dashboard with gradient text, glow, oversized display type, and ornamental motion.
- A desktop table shrunk to a phone.
- A settings area full of duplicate dashboards and setup entry points.
- A product where phone and desktop disagree about the same number.
- A portal that exposes staff complexity to students and parents.
- A clean detector scan that still leaves a confusing journey.

## 11. Owner decision register

The owner confirmed and approved all seven decisions on 12 December 2026:

| # | Decision | Approved interpretation |
| --- | --- | --- |
| 1 | **Decision bands** | Use the grouped decision band for overviews, wide Today, classroom records, Schools, and Settings identity strips. Cards remain where they carry meaning. |
| 2 | **Home → Today** | The primary destination is Today, composed around the signed-in role. The `/home` route may remain unchanged. |
| 3 | **Roll-call disclosure** | P / A / L stay visible; Excused and Remote live behind `⋯`. Remote counts as present; Excused is counted apart. |
| 4 | **Access information architecture** | Users & access and Roles & permissions move to Settings › Organization; People keeps Overview, Staff, and Leave. |
| 5 | **Academics scale rule** | Twelve is the practical tile threshold for a teacher's assigned-class presentation. School-wide roles use the progressive grade → section model introduced by the pilot review, not a school-wide tile wall. |
| 6 | **Exception-column name** | Use **To fix** for the shared actionable exception column in operational lists. |
| 7 | **Schools hub** | `/schools` uses the same operational hub on every width; Organization remains configuration rather than the desktop hub substitute. |

The owner specifically asked for a more creative, organized, and approachable model for principals, vice principals, and other school-wide personas. That model is specified in `docs/design/pilot-readonly-review-2026-12-12.md` §4 and is part of this decision's approved interpretation, subject to the epic-lock checks in §14.

Portal concepts require their own P10/P7 approval and are not settled by these decisions.

## 12. Design review scorecard

A surface is aligned only when the answer is yes to all applicable questions:

- Can a first-time user say what needs them and what to do next?
- Is the primary action visible without hunting or scrolling past a metric slab?
- Does every figure have one definition and one owning surface?
- Is the page using the band/list grammar rather than inventing local cards?
- Does the phone version feel designed for the phone rather than resized?
- Are loading, first-use, filtered-empty, no-data, error, offline, permission, and success states intentional?
- Do English, Nepali, dark mode, keyboard, reduced motion, and reduced transparency hold up?
- Does the first meaningful content appear above the fold without clipping or horizontal scrolling?
- Is the rendered evidence captured at the required sizes and correctly labeled?
- Did the change preserve intentional EdForge character instead of optimizing for a generic detector score?

## 13. Recommended implementation order

1. **Reconcile the metric and state contracts:** resolve the pilot's figure mismatches and no-school/working semantics before visual fan-out. Every figure needs a definition, denominator, time scope, inclusion rule, owning view-model, and cross-surface test.
2. **Codify shared presentation contracts:** decision band, list data view, quick look, sheet/save-bar behavior, and anonymized production-scale fixtures.
3. **Prove one complete journey per role:** Today plus the next action for teacher, principal, accountant, and admin.
4. **Unify operational lists:** Students, Payments, Staff, Accounts, then Invoices and Classrooms.
5. **Align module overviews:** Academics, Finance, People, and Schools.
6. **Finish focused tasks:** roll call, marks, take payment/receipt, and registration/setup flows.
7. **Consolidate Settings and calendar ownership.**
8. **Review and build portals separately under P10/P7.**

Each slice should ship with production-like seeded evidence at phone, tablet, and desktop sizes, both themes where supported, English/Nepali where text changes, and the existing typecheck/lint/unit/CSS/HIG/interaction gates.

## 14. Epic-lock checks after the pilot review

The seven decisions are approved, but broad implementation should not start until:

1. The metric-definition inventory resolves every pilot F1 mismatch or documents the intentional scope difference in operator-facing language.
2. The principal/VP backlog model is prototyped with anonymized production-scale fixtures: By classroom by default, By date optionally, grade groups, section states, and healthy groups subordinate to exceptions.
3. `not scheduled`, `not marked`, `partially marked`, `fully marked`, and `not applicable` are distinguished in the shared attendance state contract, and “working” is not used ambiguously for observed presence.
4. Long school/class names wrap safely in English and Nepali without fixed-height identity loss.
5. Authenticated phone evidence is captured in a seeded hosted preview at 375/390px and 727 × 400 landscape.
6. The owner accepts the updated scale model and phone evidence.

The production pilot review is the evidence baseline for these checks. Until they pass, implementation stays in narrow contract/prototype slices rather than a whole-epic fan-out.

Working artifacts for the next review:

- `docs/design/metric-definition-inventory.md` — canonical metric/state definitions, source-backed mismatches, read-model contracts, and required fixtures.
- `docs/design/prototypes/principal-classroom-backlog/` — interactive By classroom and By date compositions with desktop/tablet/phone and light/dark boards, plus validation results.
