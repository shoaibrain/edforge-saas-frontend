# P-5 · Roll call and marks (wave 5)

| | |
| --- | --- |
| **Status** | Draft for owner review (round 2: existing desktop list pages kept). Nothing is built from it until the owner approves. |
| **Canvas** | [P-5 · Roll call and marks (wave 5)](https://claude.ai/artifact/GpZ2p14vYaQeBpStHeaWoB) (private Design canvas; press Play on “Start here”) |
| **Clickable HTML** | [`index.html`](index.html): open it in a browser; switch Phone 375 / Tablet 820 / Desktop 1280 / All three at the top; every link in a frame moves to its screen |
| **Boards** | [`boards/`](boards/): one PNG per screen with the three frames side by side |
| **Issue** | #780 (final spike analysis: decisions D1–D5, Q1–Q9, owed/accounts/tablet) |

P-5 · Roll call and marks The two jobs a teacher does every day, as task screens: the dock hides, a sticky save bar holds the count and the one action, and the page title says which class and day. Desktop keeps the existing shell (top bar, sidebar) and shows the same rows; tablet shows them in two columns. Nothing is a separate design. **Roll call (Class 7 B, Sunday 21 Mangsir):** everyone starts present; P / A / L per student (44 px targets); the bar counts as you tap. Search appears only for a class of more than 25. Saving writes once (one write per intent); unsaved changes are kept on the device until you save (Q6). Taken = every student has a mark, which is what moves Today’s “212 of 598 marked” (Q7). **Marks (Second term Science, Class 8 B):** theory out of 75 and practical out of 25, total and grade as you type, “9 of 15 entered” in the header and the bar, and a mark over the full marks is caught in place, not on save.

## Screens and the fold check

Measured in each frame at its real size (phone 375×812, tablet 820×1180, desktop 1280×800) by `_build/shoot.mjs`: whether the page title is visible, and the y of the first data row from the top of the frame. A row y under the frame height means it sits above the fold.

| Screen | Phone 375×812 | Tablet 820×1180 | Desktop 1280×800 |
| --- | --- | --- | --- |
| [1 · Roll call: everyone starts present](boards/rollcall.png) | title ✓ · row y 245 | title ✓ · row y 206 | title ✓ · row y 236 |
| [2 · Roll call: three marked](boards/rollcall-marked.png) | title ✓ · row y 245 | title ✓ · row y 206 | title ✓ · row y 236 |
| [3 · Roll call: saved](boards/rollcall-saved.png) | title ✓ · row y 268 | title ✓ · row y 230 | title ✓ · row y 260 |
| [4 · A group of more than 25: search appears](boards/rollcall-large.png) | title ✓ · row y 337 | title ✓ · row y 264 | title ✓ · row y 298 |
| [5 · Marks entry: 9 of 15](boards/marks.png) | title ✓ · row y 238 | title ✓ · row y 228 | title ✓ · row y 276 |
| [6 · Marks entry: saved](boards/marks-saved.png) | title ✓ · row y 267 | title ✓ · row y 228 | title ✓ · row y 276 |

## What each screen answers

- **1 · Roll call: everyone starts present.** Opened from Today’s “Take attendance” or the class page. The dock hides; the save bar shows “15 present · 0 absent · 0 late”. No search: the class has fewer than 26 students. Tablet and desktop put the 15 rows in two columns so the whole class fits without scrolling.
- **2 · Roll call: three marked.** Two absent, one late: the bar counts live and says the changes are kept on this device until saved (Q6: autosave only while there are unsaved changes). One save writes the whole class once.
- **3 · Roll call: saved.** Saved at 10:47 with the counts; rows become status pills; “Change” reopens it while the day is open. Class 7 B now counts as marked, so Today shows 227 of 598 and 15 of 40 classes.
- **4 · A group of more than 25: search appears.** A combined group of 30 students gets a search field above the rows; under 26 it never shows. Everything else is the same screen.
- **5 · Marks entry: 9 of 15.** Second term Science for Class 8 B: theory /75 and practical /25 per student, total and grade as you type (desktop shows the grade column; tablet in the row; phone the total). Kiran Bogati’s 82 is over 75 and is flagged in place. “9 of 15 entered” is the same count as the teacher’s Today card.
- **6 · Marks entry: saved.** All 15 entered and saved, with the class average. The row stays editable until marks are published from Exams.

## Calls the docs don't cover (asked on #780)

- **Late counts as present** for “marked” and for the attendance percentage (Q7 defines taken, not late). Keep, or count late separately in the percentage?
- **Editing a saved roll call.** The boards allow “Change” until the attendance policy locks the day. Is the lock time a school setting (Attendance policy, P-4), or fixed?
- **Marks split.** The boards use theory 75 + practical 25 for Science. Is the split set per subject in Exams setup, and do subjects without a practical show one column?

## Rebuild

```bash
node docs/design/wave-5/prototypes/_build/build.mjs p5 && node docs/design/wave-5/prototypes/_build/shoot.mjs P-5-roll-call-and-marks && node docs/design/wave-5/prototypes/_build/readme.mjs p5
```

All names, schools, amounts and dates are invented sample data.
