# P-5 · Roll call and marks (wave 5)

| | |
| --- | --- |
| **Status** | Round 4, for owner review: rebaselined against production ([`review-round-4.md`](../../review-round-4.md), [`baseline/`](../../baseline/README.md)). Nothing is built from it until the owner approves it. |
| **Canvas** | [P-5 · Roll call and marks (wave 5)](https://claude.ai/artifact/GpZ2p14vYaQeBpStHeaWoB) (private Design canvas; press Play on “Start here”) |
| **Clickable HTML** | [`index.html`](index.html): open it in a browser; switch Phone 375 / Tablet 820 / Desktop 1280 / All three at the top; every link in a frame moves to its screen |
| **Boards** | [`boards/`](boards/): one PNG per screen with the three frames side by side |
| **Issue** | #780 (final spike analysis: decisions D1–D5, Q1–Q9, owed/accounts/tablet) |

P-5 · Roll call and marks The two jobs a teacher does every day, as task screens: on the phone the dock hides; on every width a sticky save bar holds the count and the one action, and the page title says which class and day. Desktop and tablet keep the existing shell (top bar with sidebar or icon rail) and show the rows in two columns (roll call) or a table (marks). One mark sheet component serves every width. **Kept from today’s screens:** absence reasons, the day lock (Change works until the school’s lock time), holidays (no roll call on a closed day), and the offline queue (unsaved changes stay on the device). **One title rule (L-16):** a classroom is called by its name, Grade 7 A, on the classroom page, the roll call, the marks page, every back link and the breadcrumb; the grade, class teacher or subject is the subtitle. Production calls the same classroom “ECD UKG SECTION A” on the phone and “World Around US” (a course) on desktop and on the roll-call back link. **The classroom page (screen 0):** production’s dark hero banner, used by no other screen, is dropped. The page opens on the same band as every overview (owner’s T shape), and has one heading per section, so the H1 “Progress” + H2 “Progress” pair goes (L-18). **Roll call (Grade 7 A, Sunday 21 Mangsir, 26 students):** everyone starts present; **P, A and L are always visible; E (Excused) and R (Remote) sit behind one “⋯” control**, the same on phone and desktop (production desktop shows all five plus a note; the phone shows three). R means the student joined from home and counts as present; E is absence with permission, counted apart. The bar counts as you tap. Search appears only for a group of more than 30. An absent student gets a reason (Sick, Leave, or Add a reason). The bar says “Not saved yet. Saving marks the class as taken.” Saving writes once; unsaved changes stay on the device (Q6). The saved state gives the lock time and the next class. Taken is what moves Today’s “113 of 272 marked” (Q7). **Marks (Second term Science, Grade 8 A):** theory out of 75 and practical out of 25, total and grade as you type, “20 of 26 entered” in the header and the bar (the teacher’s Today card says the same), a mark can be AB (absent) or EX (exempt), and a mark over the full marks is caught in place: Save stays off and the bar links to the mark to fix. The class average comes from the entered totals.

## Screens and the fold check

Measured in each frame at its real size (phone 375×812, tablet 820×1180, desktop 1280×800) by `_build/shoot.mjs`: whether the page title is visible, and the y of the first data row from the top of the frame. A row y under the frame height means it sits above the fold.

| Screen | Phone 375×812 | Tablet 820×1180 | Desktop 1280×800 |
| --- | --- | --- | --- |
| [0 · Grade 7 A: the band, not a dark hero](boards/classroom.png) | title ✓ · row y 180 | title ✓ · row y 154 | title ✓ · row y 156 |
| [1 · Roll call: everyone starts present](boards/rollcall.png) | title ✓ · row y 265 | title ✓ · row y 190 | title ✓ · row y 192 |
| [2 · Roll call: five marked](boards/rollcall-marked.png) | title ✓ · row y 265 | title ✓ · row y 190 | title ✓ · row y 192 |
| [3 · The ⋯ control: Excused, Remote, a note](boards/rollcall-more.png) | title ✓ · row y 265 | title ✓ · row y 190 | title ✓ · row y 192 |
| [4 · Roll call: saved](boards/rollcall-saved.png) | title ✓ · row y 317 | title ✓ · row y 271 | title ✓ · row y 216 |
| [5 · A group of more than 30: search appears](boards/rollcall-large.png) | title ✓ · row y 357 | title ✓ · row y 248 | title ✓ · row y 254 |
| [6 · Marks entry: 20 of 26](boards/marks.png) | title ✓ · row y 287 | title ✓ · row y 230 | title ✓ · row y 232 |
| [7 · Marks entry: saved](boards/marks-saved.png) | title ✓ · row y 287 | title ✓ · row y 259 | title ✓ · row y 232 |

## Today in production, and what changed

Each screen sits beside the matching production board from [`baseline/`](../../baseline/README.md) (captured on the internal-dev test tenant as the organization admin; names masked). L-numbers are the live findings in the baseline README, §3.

| Screen | Today boards | Closes | What changed and why |
| --- | --- | --- | --- |
| 0 · Grade 7 A: the band, not a dark hero | [phone/05-classroom-detail.jpg](../../baseline/phone/05-classroom-detail.jpg), [desktop/05-classroom-detail.jpg](../../baseline/desktop/05-classroom-detail.jpg) | L-16, L-18 | Production: the phone titles this classroom by its section, desktop by its course, and desktop opens on a dark hero banner no other screen uses. Progress repeats its own name as H1 and H2 (L-18). Proposed: the title is the classroom’s name on every surface, with grade and class teacher as the subtitle (L-16); the hero becomes the system’s band; each section has one heading. |
| 1 · Roll call: everyone starts present | [phone/06-roll-call.jpg](../../baseline/phone/06-roll-call.jpg), [tablet/04-roll-call.jpg](../../baseline/tablet/04-roll-call.jpg), [desktop/06-roll-call.jpg](../../baseline/desktop/06-roll-call.jpg) | L-16 | Production: P/A/L on the phone, P/A/L/E/R plus a note on desktop, and a back link that names the course instead of the classroom. Proposed: P, A and L on every width with E and R behind ⋯, and “Grade 7 A attendance” with “‹ Grade 7 A”. |
| 2 · Roll call: five marked | [phone/06-roll-call.jpg](../../baseline/phone/06-roll-call.jpg), [tablet/04-roll-call.jpg](../../baseline/tablet/04-roll-call.jpg), [desktop/06-roll-call.jpg](../../baseline/desktop/06-roll-call.jpg) | – | Production desktop shows five mark buttons on every row. Proposed: three, and ⋯ shows the letter once E or R is chosen (Lasata Shakya E, Sabin Adhikari R). |
| 3 · The ⋯ control: Excused, Remote, a note | [phone/06-roll-call.jpg](../../baseline/phone/06-roll-call.jpg), [tablet/04-roll-call.jpg](../../baseline/tablet/04-roll-call.jpg), [desktop/06-roll-call.jpg](../../baseline/desktop/06-roll-call.jpg) | – | Production desktop puts E, R and a note field on every row. Proposed: one menu per student, opened from ⋯: a sheet on the phone, a menu beside the row on wide screens. |
| 4 · Roll call: saved | [phone/06-roll-call.jpg](../../baseline/phone/06-roll-call.jpg), [tablet/04-roll-call.jpg](../../baseline/tablet/04-roll-call.jpg), [desktop/06-roll-call.jpg](../../baseline/desktop/06-roll-call.jpg) | L-2 | Production shows a percentage on Home as soon as anyone is marked. Proposed: saving Grade 7 A moves Today to “139 of 272 marked · 5 of 10 classrooms taken”, still with no percentage. |
| 5 · A group of more than 30: search appears | not captured | – | Not captured: production has no combined group. The rule is new: search above 30 students. |
| 6 · Marks entry: 20 of 26 | [phone/07-classroom-progress.jpg](../../baseline/phone/07-classroom-progress.jpg) | L-18 | Production’s classroom Progress (where marks live on the phone) has H1 “Progress” and H2 “Progress”. Proposed: one title, “Science marks”, with the term and classroom as the subtitle. |
| 7 · Marks entry: saved | [phone/07-classroom-progress.jpg](../../baseline/phone/07-classroom-progress.jpg) | – | As screen 6: one heading, and the saved state says what the average is computed from. |

## What each screen answers

- **0 · Grade 7 A: the band, not a dark hero.** The band’s header row is today’s period (Science 10:30, the topic). Its strip is the class: faces, 26 students, Room 12. Its columns: Attendance today (Not marked, due by 11:00), This month 93% present, Second-term marks 4 of 7 subjects (Science 20 of 26 entered), Absent 3+ days 1. Below: Students (first three by roll, “All 26”) and today’s Timetable. Phone: the dock becomes back + Take attendance + Enter marks. Drawn for the principal; the teacher’s view is the same page with “your classroom”.
- **1 · Roll call: everyone starts present.** Opened from Today’s “Take attendance” or the classroom page. The dock hides; the save bar shows “26 present · 0 absent · 0 late”. No search: the class has 30 or fewer. Tablet and desktop put the 26 rows in two columns so the whole class fits. P / A / L is a radio group with 44 px targets; ⋯ holds Excused and Remote.
- **2 · Roll call: five marked.** Two absent, one late, one excused, one remote: each absence asks for a reason (Mohan Tamang: Sick; Rojina Magar: Add a reason). Remote counts as present, so the bar reads “22 present (1 remote) · 2 absent · 1 late · 1 excused”. The bar counts live and says saving marks the class as taken; until then changes stay on this device (Q6). One save writes the whole class once.
- **3 · The ⋯ control: Excused, Remote, a note.** Excused: absent with permission, counted apart, never as absent. Remote: joined from home, counts as present (as in the code today). Add a note: seen by the class teacher and the office. Choosing one closes the menu and the ⋯ shows E or R.
- **4 · Roll call: saved.** Saved at 10:47 with the counts and the lock time (“you can change it until 4:00 today”); rows become status pills; the next step is the teacher’s next class (Grade 9 A at 12:15). Grade 7 A now counts as taken, so Today shows 139 of 272 marked and 5 of 10 classrooms taken.
- **5 · A group of more than 30: search appears.** A combined group of 34 students gets a search field above the rows; at 30 or fewer it never shows, so a full classroom (up to 30 here) never needs it. Everything else is the same screen.
- **6 · Marks entry: 20 of 26.** Second term Science for Grade 8 A: theory /75 and practical /25 per student, total and grade as you type (desktop shows the grade column; tablet in the row; phone the total). Kiran Bogati’s 82 is over 75 and is flagged in place; Save stays off and the bar offers “Go to the mark to fix”. “20 of 26 entered” is the same count as the teacher’s Today card (6 left).
- **7 · Marks entry: saved.** 25 entered and Manoj Rai marked AB (absent), saved at 11:20. The class average is computed from the 25 totals. Marks stay editable until results are published from Exams.
## Data sources

Where each figure comes from in the live app. **Derivable** means the page computes it on the device from reads the app already makes.

| Figure | Source today | Status |
| --- | --- | --- |
| Roll call: roster, absence reasons, lock time | Section roster and the attendance write; reasons and lock window from the attendance policy | Exists |
| Marks: AB/EX, totals, average | Exam marks read and write (`MarksTab` / `RecordMarksStep`; one path to keep) | Exists |

## Calls the docs don't cover (asked on #780)

- **E and R behind “more”.** P, A and L stay visible; Excused and Remote open from ⋯ on every width, and the ⋯ shows E or R once chosen. Remote counts as present; Excused is counted apart from absent. Confirm both meanings.
- **Late counts as present** for “marked” and for the attendance percentage (Q7 defines taken, not late). Keep, or count late separately in the percentage?
- **Editing a saved roll call.** The boards allow “Change” until the attendance policy locks the day. Is the lock time a school setting (Attendance policy, P-4), or fixed?
- **Marks split.** The boards use theory 75 + practical 25 for Science. Is the split set per subject in Exams setup, and do subjects without a practical show one column?

## Rebuild

```bash
node docs/design/wave-5/prototypes/_build/build.mjs p5 && node docs/design/wave-5/prototypes/_build/shoot.mjs P-5-roll-call-and-marks && node docs/design/wave-5/prototypes/_build/readme.mjs p5
```

All names, schools, amounts and dates are invented sample data.
