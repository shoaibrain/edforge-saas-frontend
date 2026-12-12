# Principal/VP attendance backlog — design compositions

**Status:** static design prototype for owner review
**Application code changed:** none
**Evidence type:** `design-prototype`, with rendered screenshots and DOM measurements

Open `index.html` directly in a browser; no server or dependency install is needed.

Useful variants:

- `index.html` — By classroom, light
- `index.html?view=date` — By date, light
- `index.html?theme=dark` — By classroom, dark
- `index.html?view=date&theme=dark` — By date, dark

## 1. The problem being solved

The production backlog repeats classroom links under each date and hides additional rows behind “and N more.” A principal cannot easily see repeated non-completion or which classroom to open first.

These compositions retain the useful By date question while making **By classroom** the default operational view.

## 2. Synthetic pilot-scale fixture

All names are invented. The fixture contains **14 unique classrooms** and **67 unmarked classroom-day instances** over five school days:

| Date | Unmarked classrooms |
| --- | ---: |
| 21 Mangsir | 14 |
| 22 Mangsir | 14 |
| 23 Mangsir | 14 |
| 24 Mangsir | 13 |
| 25 Mangsir | 12 |
| **Total classroom-days** | **67** |

Two classrooms demonstrate other states: one is taken on 25 Mangsir, and one has no class on 24 Mangsir and is taken on 25 Mangsir. No-school/no-class states are excluded from the missing count.

## 3. By classroom — default

Each classroom appears once with:

- Classroom and grade group
- Teacher
- Five daily states
- Missing-day count
- Action opening the latest unmarked day

Groups follow a school-stage order: Grades 1–5, Grades 6–8, Grades 9–12, then Combined grades. A combined-grade classroom is counted once.

The design deliberately avoids the previous date-first repetition, a school-wide tile wall, and large metric cards. The title itself carries the honest units:

> 67 classroom-days not marked · 14 classrooms · last 5 school days

Desktop and tablet use tables with hairline-separated rows. Phone uses grouped cards with the same content and a full-width latest-missing-day action; no phone table is shown.

## 4. By date — secondary operational view

By date answers “who was not marked on this particular day?”

- Only the latest day is expanded initially.
- Earlier days remain visible as collapsed groups with their exact unmarked count.
- Expanding a day reveals every affected classroom; there is no hidden “and N more” tail.
- Headers report the count for that date, not the full 67-day total.

The disclosure is a native keyboard-accessible `details`/`summary` control, not a custom dropdown or modal.

## 5. Working prototype behavior

- Switch By classroom / By date.
- Search by classroom or teacher.
- Filter by grade group.
- Toggle light/dark theme.
- Open an action to preview its destination without changing attendance.
- Expand/collapse dates.
- Clear filters to reach a designed no-match state.

## 6. Rendered validation

Eight variants were rendered sequentially in Chromium with reduced motion:

| View | Theme | Widths |
| --- | --- | --- |
| By classroom | Light | 1280 × 800 · 820 × 1180 · 390 × 844 |
| By date | Light | 1280 × 800 · 820 × 1180 · 390 × 844 |
| By classroom | Dark | 1280 × 800 · 390 × 844 |

Results across all variants:

- **0 horizontal overflow**
- **0 console errors**
- **0 controls below 44px** at tablet/phone
- Search input is **16px**
- Phone shows **0 tables** and the expected grouped cards
- Action preview opens and closes correctly
- Exactly one date is expanded initially in By date
- Impeccable static HTML detector: **0 findings**

Machine-readable measurements are in `boards/validation.json`.

## 7. Boards

### By classroom

- `boards/by-classroom-desktop.png`
- `boards/by-classroom-tablet.png`
- `boards/by-classroom-phone.png`
- `boards/by-classroom-desktop-dark.png`
- `boards/by-classroom-phone-dark.png`

### By date

- `boards/by-date-desktop.png`
- `boards/by-date-tablet.png`
- `boards/by-date-phone.png`

The HTML is canonical. PNGs are generated review artifacts.

## 8. Accessibility and craft decisions

- Semantic tint for action and current selection.
- Amber for not marked, teal for taken, neutral for no class; letters and labels reinforce color.
- Full borders and hairlines rather than one-sided accent bars.
- No gradient text, glass treatment, nested metric cards, sparklines, or decorative motion.
- Visible focus treatment and 44px interactive controls.
- Long classroom names wrap with `overflow-wrap: anywhere`.
- Reduced-motion support.
- Empty state explains the problem and offers Clear filters.

## 9. Remaining epic-lock checks

- Validate real Nepali content and Devanagari digits in a seeded preview; this composition is English with one long mixed-grade name.
- Validate long school names separately in the Schools hub.
- Confirm the exact teacher wording for attendance states and the monthly-report relationship.
- Capture authenticated production-like phone states at 375/390px and 727 × 400 landscape.
- Confirm healthy-grade collapse/order behavior on a larger school fixture.
- Obtain owner acceptance of this scale model before broad implementation.

## 10. Implementation handoff

Extend the current date-first backlog model rather than replacing it:

- Derive a classroom-first map by `sectionId`.
- Keep `classroomDays` and `uniqueClassrooms` as separate computed values.
- Preserve `not_scheduled`, `no_school`, `not_marked`, `partial`, `complete`, `unavailable`, and `not_applicable` semantics.
- Use the school's configured grade order and count combined-grade sections once.
- Open the latest unmarked day, not a generic classroom overview.
- Keep the full Classrooms list separate and link to it.
- Use incumbent Overview/page-kit primitives; do not introduce a parallel design system.

The cross-surface metric and fixture requirements are in `docs/design/metric-definition-inventory.md`.
