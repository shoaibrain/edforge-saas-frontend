# P-1 · Home = Today, widened (wave 5)

| | |
| --- | --- |
| **Status** | Draft for owner review (round 2: existing desktop list pages kept). Nothing is built from it until the owner approves. |
| **Canvas** | [P-1 · Home = Today, widened (wave 5)](https://claude.ai/artifact/B9Qj8iBp7LNuqobyCtZDER) (private Design canvas; press Play on “Start here”) |
| **Clickable HTML** | [`index.html`](index.html): open it in a browser; switch Phone 375 / Tablet 820 / Desktop 1280 / All three at the top; every link in a frame moves to its screen |
| **Boards** | [`boards/`](boards/): one PNG per screen with the three frames side by side |
| **Issue** | #780 (final spike analysis: decisions D1–D5, Q1–Q9, owed/accounts/tablet) |

P-1 · Home = Today, widened Desktop and tablet Home become the phone’s Today (D3): the same large title, the same cards in the same order per role, the same Needs you rows and the same lower list. No KPI band and no widget grid. On desktop the existing shell keeps its top bar (the school switcher, “Good morning” with the BS date, the avatar) and its sidebar. Every figure on Today has one home, its module overview, and shows the same number there (L-1…L-4). **The attendance headline is honest (Q7, L-2):** while marking is incomplete it says “212 of 598 marked · 14 of 40 classes”, never a percentage; “94% present” appears only once every class has marked (screen 5). **Desktop:** the cards sit side by side (four at most; the “Coming up” card is left out because its list sits right beside Needs you), with Needs you and the role’s list in two columns. **Tablet:** the phone’s swipeable cards with dots, then the two lists in two columns. **Phone:** unchanged from round 1 except the headline. Persona places in the dock and sidebar follow P-4. The list pages behind each card keep their existing desktop design (P-2).

## Screens and the fold check

Measured in each frame at its real size (phone 375×812, tablet 820×1180, desktop 1280×800) by `_build/shoot.mjs`: whether the page title is visible, and the y of the first data row from the top of the frame. A row y under the frame height means it sits above the fold.

| Screen | Phone 375×812 | Tablet 820×1180 | Desktop 1280×800 |
| --- | --- | --- | --- |
| [1 · Organization admin](boards/today-admin.png) | title ✓ · row y 100 | title ✓ · row y 90 | title ✓ · row y 120 |
| [2 · Principal](boards/today-principal.png) | title ✓ · row y 100 | title ✓ · row y 90 | title ✓ · row y 120 |
| [3 · Teacher](boards/today-teacher.png) | title ✓ · row y 100 | title ✓ · row y 90 | title ✓ · row y 120 |
| [4 · Accountant](boards/today-accountant.png) | title ✓ · row y 100 | title ✓ · row y 90 | title ✓ · row y 120 |
| [5 · Principal, after every class has marked](boards/today-done.png) | title ✓ · row y 100 | title ✓ · row y 90 | title ✓ · row y 120 |

## What each screen answers

- **1 · Organization admin.** Admin: Attendance (brand), Fees today, Staff sign-ins, Exams; Coming up as a card on phone and tablet, as the list on desktop. Each card’s button opens the place that owns the figure. The desktop sidebar has the dock’s Level 1 places with the same badges, plus Calendar and Settings as they are today.
- **2 · Principal.** Principal: Attendance, Not marked yet, Exams, Staff away, Coming up. One denominator per figure: “26 classes” on the card, in Needs you and on the button.
- **3 · Teacher.** Teacher: Up next, Marks to enter, Your day, Your students, then Needs you and Your day. Three places only (Today, Classes, Students): a simpler app, not the admin app with things hidden.
- **4 · Accountant.** Accountant: Take a payment (brand), Collected today, Overdue, Due this week; Needs you and Just now. Today replaces the admin home and the Finance overview for this role. “Overdue NPR 32.6 lakh” is the Finance overview’s figure, to the rupee.
- **5 · Principal, after every class has marked.** At 2:00 every class has marked, so the headline becomes “94% present · 562 of 598 students · all 40 classes marked” and its button lists the absent. Before that moment no percentage is shown anywhere (L-2: production showed “100% present” with 17 of 269 marked).

## Calls the docs don't cover (asked on #780)

- **Desktop card count.** Desktop shows four cards side by side and drops the “Coming up” card because its list sits beside Needs you. Keep, or show all five in a scrolling row as on the phone?
- **Where the attendance “no %” rule applies.** The headline shows no percentage until every expected class has marked (Q7). Should the Academics overview’s “attendance by grade” follow the same rule per grade (“Not taken” until the grade is complete)? The boards assume yes.
- **Organization admin with several schools.** Today shows the active school. Should an admin with more than one school see an organization Today instead (P-6 covers `/schools`)?

## Rebuild

```bash
node docs/design/wave-5/prototypes/_build/build.mjs p1 && node docs/design/wave-5/prototypes/_build/shoot.mjs P-1-home-today && node docs/design/wave-5/prototypes/_build/readme.mjs p1
```

All names, schools, amounts and dates are invented sample data.
