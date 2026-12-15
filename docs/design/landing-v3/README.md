# Landing pages v3.1: build spec

Approved by the owner on 15 Dec 2026. This folder is the source of truth for the build. Do not work from the hosted link; work from these files.

- `mockup.html`: the approved interactive mockup. Open it in a browser. The top bar switches page, persona, device (Phone 390, Phone 360, Desktop), theme and language. The "How it works" tab holds the rules below.
- `shots/`: 76 reference screenshots, named `<view>-<width>-<theme>.webp`, where view is `today-<persona>` (admin, principal, vp, accountant, teacher, parent, student, staff), `academics`, `people`, `finance` or `calendar`, and width is `390`, `360` or `desk`. Phone shots show the full page height with the dock at the bottom. `state-*` shots show the presence sheet, the folded week calendar and the opened attendance month.
- Figures in the mockup are samples from the test tenant. Every number on a built page comes from the API with the accuracy rules below.

A PR matches the design when its Vercel preview, at 390, 360 and 1280 wide, in light and dark, matches the screenshot for the page and persona it touches: the same blocks in the same order, the same type sizes and colours, and nothing that overflows or is clipped.

## 1. Tokens (packages/theme)

Use the existing tokens. v3.1 changes only these:

- **Dark area colours.** In `.dark`, `--area-academics`, `--area-people` and `--area-finance` (and their `-tile` values) still hold the light triplets, so they glare. Point them at the existing dark `--area-*-mark` values (academics 144 122 215, people 221 140 195, finance 130 172 240 or the current finance mark).
- **Status colour.** Waiting / needs action uses the `state-warning` tokens (amber). Crayon orange is no longer a status colour anywhere on these pages, so orange never means two things.
- **Closures.** A school closure or festival is calendar gold (`crayon-gold`), never red. Red means a problem only.

Colour has three jobs and they never swap:

| Layer | Tokens | Used only for |
|---|---|---|
| Action | `--tint` | The one filled button per screen, the current tab, today's date, links |
| Area | `--area-home/academics/people/finance`, `crayon-gold` for calendar | The 32 px glyph tile on a row, and data marks of that area (exam dots violet, money blue, events gold) |
| State | `--state-success/warning/danger`, neutral | Always an icon plus a word. Never colour alone |

Big numbers stay in ink. Area colour never fills a large surface.

## 2. Type

Inter only (Noto Sans Devanagari for Nepali). One scale, from the existing `--text-phone-*` tokens:

| Role | Phone | Desktop |
|---|---|---|
| Figure | 32 / 700, tabular | 32 |
| Card title | 22 / 600 | 22 |
| Row title, body | 17 / 500 | 15 / 600 |
| Secondary | 15 | 13 |
| Footnote (floor) | 13 | 13 |

Nothing that is read is under 13 px. Only the dock tab names and badge digits are 12 px.

**No big page titles (design-system rule).** Pages have no visible H1 or headline callout (no date title, no "Third Terminal", no "2 of 36 staff use EdForge" as a heading). The content and the dock say where you are. Keep a visually hidden H1 for screen readers. Where it helps, one quiet 13 px line at the top (Today: "Tuesday 29 Mangsir · 15 Dec"). The Calendar keeps its month name at 17 / 600 because it labels the month arrows. Key facts live in the first card as a figure, not as a page title.

No sentence restates what the cards below it show. There is no greeting text on any page. The greeting is a small glass note at the top on the first open of the day only, gone after about 3 seconds (`role="status"`, no motion under reduced motion).

## 3. Touch and layout

- Every target is at least 44 × 44. List rows 56 (52 on desktop), dock tabs 56, the dock circle 64.
- Inset grouped lists (16 px radius, 0.5 px separators inset past the glyph), 16 px page margins, section headers in 15 / 600 sentence case with an optional right-aligned footnote.
- Desktop is the same blocks in two columns (main about 1.55 fr, side 1 fr, max 1100 px; calendar 2.2 fr / 1 fr). Phone stacks main then side. See each page's `main` and `side` lists in `mockup.html` (object `PG`).
- Press feedback is a fill, never a size change.
- Responsive by container width (`@container`), not only by viewport.
- **Graphs on phones (design-system rule).** On a phone, any data whose point is a trend or a pattern over days (attendance, money collected, marks over a term) is a compact graph: a bar chart or a day strip, with its total or percentage printed beside it and a tap to open the detail. Never a table or a month calendar on a phone for this. Desktop may show the calendar or table.

## 4. The adaptive dock (apps/shell PhoneDock)

Builds on the current PhoneDock. Changes:

1. **Names always visible.** Each tab shows its icon and a 12 px name. Tabs have equal fixed widths (`flex: 1 1 0` inside the capsule), so no tab moves sideways when another becomes active.
2. **Condense without moving.** Scrolling down fades the names and lowers the tabs from 56 to 46 px. Scrolling up, stopping for one second, or reaching the top restores them. Horizontal positions never change, so a tap cannot land on a different tab.
3. **No tapping race.** While the content is scrolling, a tap stops the scroll and does nothing else. The dock ignores taps until it has been still for 120 ms.
4. **Context circle.** The round button is the account by default. When the page publishes a primary action (Take attendance, Record payment, Remind the invited) and that action has scrolled out of view, the circle becomes that action (tint fill, icon, a short label above it). It never shows both at once. Use the existing phone-chrome slot.
5. Press-and-hold to name a tab is no longer needed and can go.
6. Hide the dock while the on-screen keyboard is open. Landscape and tablet use the rail.

Tabs per persona (Level 1): admin Today, People, Academics, Finance. Principal Today, Academics, People, Finance. Vice principal Today, Academics, People, Calendar. Accountant Today, Finance, Students, Calendar. Teacher Today, Classes, Students, Calendar. Support staff Today, Calendar, People. Parent Home, Marks, Fees. Student Home, Marks, Calendar.

## 5. CalendarGrid (packages/ui)

One headless grid replaces the nine month renderers (`calendar/MonthView`, `calendar/CalendarMonth`, `calendar/MiniMonth`, `calendar/YearView`, `BsDatePicker`, `AttendanceHeatmap`, `portal-shared/PortalCalendarGrid`, finance `BillingCalendar`, academics `attendance/MonthlyReport`).

```ts
<CalendarGrid
  days={BsDay[]}                       // from @edforge/date-utils; AD shown beside
  density="week" | "month" | "full" | "heat" | "strip"
  marks={(day) => Mark[]}              // up to 3: exam | event | due
  heat={(day) => HeatState | undefined}// present | absent | none, or a step 1..4
  selection="none" | "single" | "range"
  value / onChange
  label                                // accessible name; each day also gets a spoken label
/>
```

- **week**: one row, BS number with AD under it, dots. Today strip, calendar folded state.
- **month**: phone month, BS number in a 30 px circle, up to 3 dots under it, 44 px cells.
- **full**: desktop month, AD in the corner, event labels in the cell (2 lines max).
- **heat**: a filled cell per day (attendance states, or a 4-step money ramp in finance blue). Absent is also underlined so it reads without colour.
- **strip**: one row of school days only, no numbers, for a phone summary (attendance).
- Today is a tint circle; the selected day is a tint ring; Saturday and the school's weekly off day are in tertiary ink; closures are gold.
- Roving keyboard focus (arrow keys, Home, End, Page Up and Down for month).

Phone calendar page: month with dots, a handle under the grid that folds it to the selected week and back, the selected day's plan, then "Coming up". Ordinary days stay quiet. Desktop: full density plus the agenda column.

Migration order, one PR per deleted variant: AttendanceHeatmap and PortalCalendarGrid, then BillingCalendar, then MonthlyReport, then BsDatePicker, then MonthView and CalendarMonth merge (MiniMonth and YearView become presets).

## 6. Pages

Order of blocks is the order in the screenshots. Every block not listed here is removed from the page.

- **Today, school admin** (TenantAdmin): adoption card (figure, bar, breakdown, Remind button as the page's primary action), Needs you (setup problems such as timetable, students without guardians, teachers without classes), Around the school, This week.
- **Today, principal**: Attendance card (figure of students marked, bar, grade grid with a word in every tile: Done, Partly, Not yet; absent count badge), Needs you, Around the school, This week, Good news (a true streak).
- **Today, vice principal**: Attendance grade grid, Needs you (periods needing cover, class days not marked), Exams under way, This week.
- **Today, accountant**: Received today (figure, cash and bank split, Record payment as the primary action), Due this week, Needs you (receipts to reconcile), This week.
- **Today, teacher**: Up next card with Take attendance (primary action), Your day on the bell schedule with the moving Now line and marked / not marked states, Around the school, Guardians who have not opened EdForge with the WhatsApp nudge.
- **Today, parent**: child switcher, Present today card (who marked it, when), attendance summary (phone: percentage, days, absent dates and a strip; tap opens the month; desktop: the month), Fees, Coming up, From the school.
- **Today, student**: Now card, Your day, My attendance (same summary pattern), Coming up.
- **Today, support staff** (nurse, counsellor, driver, office): This week, From the school, My leave, Around the school.
- **Academics**: term bar card (term, day, end date), Attendance today grade grid, Needs you, Exams this year as a list with counts (zero is grey, never a badge), Coming up.
- **People**: adoption card (figure, bar, breakdown, one action), Around the school, Teams with counts, Leave.
- **Finance**: owed card (amount owed as the figure, paid % with its denominator), How late as one bar plus a row per band, Received today, Collected each day (phone: bar graph with the month total; desktop: heat calendar), audit footnote.
- **Calendar**: as section 5.

## 7. Presence

Avatar stack (3 faces) plus "12 here now", opening a searchable sheet (phone) or dialog (desktop) with Online, Earlier and Not yet. Data and privacy rules are in edforge#1884 / #1885.

## 8. Accuracy

Missing data reads "Not marked yet", never 0. Every percentage prints its count and denominator nearby. Streaks and attendance percentages use marked days only. Finance definitions follow the audit (edforge #1877 to #1879).

## 9. Nepali

Strings in the mockup are a machine draft for native review. Use the i18n keys; digits follow the language.
