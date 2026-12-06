# P-5 · Roll call and marks (wave 5)

| | |
| --- | --- |
| **Status** | Round 3, for owner review. It follows two independent reviews ([`review-round-3.md`](../../review-round-3.md)). Nothing is built from it until the owner approves it. |
| **Canvas** | [P-5 · Roll call and marks (wave 5)](https://claude.ai/artifact/GpZ2p14vYaQeBpStHeaWoB) (private Design canvas; press Play on “Start here”) |
| **Clickable HTML** | [`index.html`](index.html): open it in a browser; switch Phone 375 / Tablet 820 / Desktop 1280 / All three at the top; every link in a frame moves to its screen |
| **Boards** | [`boards/`](boards/): one PNG per screen with the three frames side by side |
| **Issue** | #780 (final spike analysis: decisions D1–D5, Q1–Q9, owed/accounts/tablet) |

P-5 · Roll call and marks The two jobs a teacher does every day, as task screens: on the phone the dock hides; on every width a sticky save bar holds the count and the one action, and the page title says which class and day. Desktop and tablet keep the existing shell (top bar with sidebar or icon rail) and show the rows in two columns (roll call) or a table (marks). One mark sheet component serves every width. **Kept from today’s screens:** absence reasons, the day lock (Change works until the school’s lock time), holidays (no roll call on a closed day), and the offline queue (unsaved changes stay on the device). **Roll call (Class 7 B, Sunday 21 Mangsir):** everyone starts present; P / A / L per student (44 px targets); the bar counts as you tap. Search appears only for a class of more than 25. An absent student gets a reason (Sick, Leave, or Add a reason). The bar says “Not saved yet. Saving marks the class as taken.” Saving writes once; unsaved changes stay on the device (Q6). The saved state gives the lock time and the next class. Taken is what moves Today’s “212 of 598 marked” (Q7). **Marks (Second term Science, Class 8 B):** theory out of 75 and practical out of 25, total and grade as you type, “9 of 15 entered” in the header and the bar, a mark can be AB (absent) or EX (exempt), and a mark over the full marks is caught in place: Save stays off and the bar links to the mark to fix. The class average comes from the entered totals.

## Screens and the fold check

Measured in each frame at its real size (phone 375×812, tablet 820×1180, desktop 1280×800) by `_build/shoot.mjs`: whether the page title is visible, and the y of the first data row from the top of the frame. A row y under the frame height means it sits above the fold.

| Screen | Phone 375×812 | Tablet 820×1180 | Desktop 1280×800 |
| --- | --- | --- | --- |
| [1 · Roll call: everyone starts present](boards/rollcall.png) | title ✓ · row y 245 | title ✓ · row y 190 | title ✓ · row y 192 |
| [2 · Roll call: three marked](boards/rollcall-marked.png) | title ✓ · row y 245 | title ✓ · row y 190 | title ✓ · row y 192 |
| [3 · Roll call: saved](boards/rollcall-saved.png) | title ✓ · row y 317 | title ✓ · row y 214 | title ✓ · row y 216 |
| [4 · A group of more than 25: search appears](boards/rollcall-large.png) | title ✓ · row y 337 | title ✓ · row y 248 | title ✓ · row y 254 |
| [5 · Marks entry: 9 of 15](boards/marks.png) | title ✓ · row y 287 | title ✓ · row y 230 | title ✓ · row y 232 |
| [6 · Marks entry: saved](boards/marks-saved.png) | title ✓ · row y 287 | title ✓ · row y 259 | title ✓ · row y 232 |

## What each screen answers

- **1 · Roll call: everyone starts present.** Opened from Today’s “Take attendance” or the class page. The dock hides; the save bar shows “15 present · 0 absent · 0 late”. No search: the class has fewer than 26 students. Tablet and desktop put the 15 rows in two columns so the whole class fits. P / A / L is a radio group with 44 px targets.
- **2 · Roll call: three marked.** Two absent, one late: each absence asks for a reason (Mohan Tamang: Sick; Rojina Magar: Add a reason). The bar counts live and says saving marks the class as taken; until then changes stay on this device (Q6). One save writes the whole class once.
- **3 · Roll call: saved.** Saved at 10:47 with the counts and the lock time (“you can change it until 4:00 today”); rows become status pills; the next step is the teacher’s next class (9 A at 12:15). Class 7 B now counts as marked, so Today shows 227 of 598 and 15 of 40 classes.
- **4 · A group of more than 25: search appears.** A combined group of 30 students gets a search field above the rows; under 26 it never shows. Everything else is the same screen.
- **5 · Marks entry: 9 of 15.** Second term Science for Class 8 B: theory /75 and practical /25 per student, total and grade as you type (desktop shows the grade column; tablet in the row; phone the total). Kiran Bogati’s 82 is over 75 and is flagged in place; Save stays off and the bar offers “Go to the mark to fix”. “9 of 15 entered” is the same count as the teacher’s Today card (6 left).
- **6 · Marks entry: saved.** 14 entered and Manoj Rai marked AB (absent), saved at 11:20. The class average, 75 (B+), is computed from the 14 totals. Marks stay editable until results are published from Exams.
## Data sources

Where each figure comes from in the live app. **Derivable** means the page computes it on the device from reads the app already makes.

| Figure | Source today | Status |
| --- | --- | --- |
| Roll call: roster, absence reasons, lock time | Section roster and the attendance write; reasons and lock window from the attendance policy | Exists |
| Marks: AB/EX, totals, average | Exam marks read and write (`MarksTab` / `RecordMarksStep`; one path to keep) | Exists |

## Calls the docs don't cover (asked on #780)

- **Late counts as present** for “marked” and for the attendance percentage (Q7 defines taken, not late). Keep, or count late separately in the percentage?
- **Editing a saved roll call.** The boards allow “Change” until the attendance policy locks the day. Is the lock time a school setting (Attendance policy, P-4), or fixed?
- **Marks split.** The boards use theory 75 + practical 25 for Science. Is the split set per subject in Exams setup, and do subjects without a practical show one column?

## Rebuild

```bash
node docs/design/wave-5/prototypes/_build/build.mjs p5 && node docs/design/wave-5/prototypes/_build/shoot.mjs P-5-roll-call-and-marks && node docs/design/wave-5/prototypes/_build/readme.mjs p5
```

All names, schools, amounts and dates are invented sample data.
