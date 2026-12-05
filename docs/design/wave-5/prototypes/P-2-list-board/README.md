# P-2 · List board: Students + Payments (wave 5)

| | |
| --- | --- |
| **Status** | Draft for owner review (round 1). Nothing is built from it until the owner approves. |
| **Canvas** | [P-2 · List board: Students + Payments (wave 5)](https://claude.ai/artifact/GaPpiDD6bJWEYJKBDaZT6E) (private Design canvas; press Play on “Start here”) |
| **Clickable HTML** | [`index.html`](index.html): open it in a browser; switch Phone 375 / Tablet 820 / Desktop 1280 / All three at the top; every link in a frame moves to its screen |
| **Boards** | [`boards/`](boards/): one PNG per screen with the three frames side by side |
| **Issue** | #780 (final spike analysis: decisions D1–D5, Q1–Q9, owed/accounts/tablet) |

P-2 · List board: Students and Payments The one list data view (phone spec §6.5, audit §7.2) on every width. It becomes the template for every list (Classrooms, Exams, Invoices, Accounts, Staff, Leave, Users & Access). **Order on every width (§7.3):** title and one primary action → **one summary line** (at most two figures, the band’s breakdown one tap away under “Summary”) → search with the **filter button beside it** and removable chips, **pinned while scrolling** → rows → **server paging at 25** (D4). **Rows are real links** (L-5): open in a new tab, copy the link, keyboard focus. **Phone:** card rows; “Show 25 more”. **Tablet (widened phone):** the same card rows with one more field per row and a chevron; the filter sheet. **Desktop:** the same fields as table columns (FieldSpec `column`), the filter sheet as a popover under the button, page controls. Same URL keys on every width, so crossing 768 px keeps the filters (#752 LAY-11).

## Screens and the fold check

Measured in each frame at its real size (phone 375×812, tablet 820×1180, desktop 1280×800) by `_build/shoot.mjs`: whether the page title is visible, and the y of the first data row from the top of the frame. A row y under the frame height means it sits above the fold.

| Screen | Phone 375×812 | Tablet 820×1180 | Desktop 1280×800 |
| --- | --- | --- | --- |
| [1 · Students](boards/students.png) | title ✓ · row y 256 | title ✓ · row y 218 | title ✓ · row y 246 |
| [2 · Summary opened](boards/students-summary.png) | title ✓ · row y 503 | title ✓ · row y 358 | title ✓ · row y 386 |
| [3 · Filters](boards/students-filter.png) | title ✓ · row y 256 | title ✓ · row y 218 | title ✓ · row y 246 |
| [4 · Filtered (Fee overdue)](boards/students-filtered.png) | title ✓ · row y 273 | title ✓ · row y 234 | title ✓ · row y 262 |
| [5 · No match](boards/students-empty.png) | title ✓ · row y 244 | title ✓ · row y 234 | title ✓ · row y 222 |
| [6 · A row opens the record](boards/student.png) | title ✓ · row y 222 | title ✓ · row y 212 | title ✓ · row y 196 |
| [7 · Payments](boards/payments.png) | title ✓ · row y 292 | title ✓ · row y 254 | title ✓ · row y 246 |
| [8 · Summary opened](boards/payments-summary.png) | title ✓ · row y 540 | title ✓ · row y 486 | title ✓ · row y 479 |
| [9 · Filters](boards/payments-filter.png) | title ✓ · row y 292 | title ✓ · row y 254 | title ✓ · row y 246 |
| [10 · Filtered (Cash, Today)](boards/payments-filtered.png) | title ✓ · row y 280 | title ✓ · row y 270 | title ✓ · row y 262 |
| [11 · A row opens the receipt](boards/receipt.png) | title ✓ · row y 180 | title ✓ · row y 170 | title ✓ · row y 154 |

## What each screen answers

- **1 · Students.** Title + Admit student; “598 active students · 14 absent today” + Summary; search + filter button; 25 rows; paging. Replaces the 46-call, 20,550 px page with ≈ 25 rows from one paged read.
- **2 · Summary opened.** The band’s figures (by grade, joined, left, fees overdue) move behind “Summary”: an inline panel on every width. Rows stay where they were.
- **3 · Filters.** The same groups on every width: Class, Status, Show. OR within a group, AND across. “Show 9 results” counts live. A popover on desktop, a sheet on tablet and phone.
- **4 · Filtered (Fee overdue).** The filter button turns tint with a count; the chip removes the filter; the summary line restates the population (“9 of 598 active students · fee overdue”).
- **5 · No match.** Never blank: names the cause and offers “Clear filters”.
- **6 · A row opens the record.** Rows are links to the student’s page: pushed with “‹ Students” on phone and tablet, a full page on desktop. Take a payment is the record’s action.
- **7 · Payments.** Title + Take a payment (now visible on phone too, X5); “Mangsir: NPR 18,42,500 · 412 payments” + Summary; rows grouped by BS day on phone and tablet, a When column on desktop. Server paged, no /payments drain.
- **8 · Summary opened.** Method split and the day strip, behind Summary instead of above the list (the desktop band’s month strip).
- **9 · Filters.** Method, Day, Class.
- **10 · Filtered (Cash, Today).** Chip, count on the button, and the summary line restates what is shown.
- **11 · A row opens the receipt.** The receipt is a real URL (it is sent to guardians, Q1: never moves).

## Calls the docs don't cover (asked on #780)

- **Students summary line.** “598 active students · 14 absent today”, with the age/grade breakdown under Summary. Is “absent today” the right second figure, or “31 with fees overdue”?
- **Phone and tablet paging.** “Show 25 more” appends the next page; desktop pages with ‹ ›. Agreed, or page on every width?
- **Payments default.** The list opens on the current BS month (Mangsir) with the month total in the summary line. Or should it open on Today?

## Rebuild

```bash
node docs/design/wave-5/prototypes/_build/build.mjs p2 && node docs/design/wave-5/prototypes/_build/shoot.mjs P-2-list-board && node docs/design/wave-5/prototypes/_build/readme.mjs p2
```

All names, schools, amounts and dates are invented sample data.
