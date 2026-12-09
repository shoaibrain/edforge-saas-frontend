# V1 close-out progress ledger

One line per ticket: id · issue · commit · status. A ticket's own commit
cannot name its own SHA, so a line reads `this commit` until the next
ticket's commit fills it in.

| Ticket | Issue | Commit | Status |
| --- | --- | --- | --- |
| S0-01 | #800 | 54a27f2 | done |
| S0-02 | #801 | d07724d | done |
| S0-03 | #802 | 0776946 | done |
| S0-04 | #803 | 93c73bf | done |
| S0-05 | #804 | 549e912 | done |
| S0-06 | #805 | 3a1b2ce | done |
| S0-02 fix-forward | #801 | 7f0306f | done (honest mock shapes; budgets re-baselined) |
| S0 boundary: merge origin/main (bd380b1) + budgets | #801 | faaaf0f | done |
| S1-01 | #806 | afafea9 | done |
| S0-02 fix-forward: families honour includeMembers | #801 | 13864f0 | done |
| S1-02 | #807 | 13b50f2 | done |
| S1-03 | #808 | e8b3982 | done (budget 14/21/21, not 10: shell boot alone is 11 reads) |
| S1-04 | #809 | 4507e84 | done |
| S1-05 | #810 | e961b38 | done |
| S1-06 | #811 | daab616 | done |
| S1-07 | #812 | a2270ff | done |
| S1-08 | #813 | 693f6d1 | done |
| S1-09 | #814 | 4ac6f39 | done |
| S1-10 | #815 | c04f16f | done |
| S1-11 | #816 | 2d72db5 | done |
| S1-12 | #817 | 3266ccb | done |
| S1-13 | #818 | f8f53ef | done |
| S1-14 | #819 | b790a31 | done |
| S1-15 | #820 | 0c8ad55 | done |
| S1-16 | #821 | 5e6205b | done |
| S1-17 | #822 | e5b78e4 | done |
| S1-18 | #823 | 53adb05 | done |
| S1-19 | #824 | 76dfbbc | done |
| S1-20 | #825 | 6bab6e5 | done |
| S2-01 | #826 | 8e94135 | done |
| S2-02 | #827 | 5a208f0 | done |
| S2-03 | #828 | cebef0a | done |
| S2-04 | #829 | 3fb8833 | done |
| S2-05 | #830 | 91df21c | done |
| S2-06 | #831 | 9f2a86c | done |
| S2-07 | #832 | c2f7e91 | done |
| S2-08 | #833 | bab9c04 | done |
| S2-09 | #834 | 0a2ace7 | done |
| S2-10 | #835 | 08cfe51 | done |
| S2-11 | #836 | 7c10880 | done |
| S2-12 | #837 | 9ac70bb | done |
| S2-13 | #838 | bfd6be5 | done |
| S2-14 | #839 | ab6e54d | done |
| S2-15 | #840 | 4feb935 | done |
| S2-16 | #841 | 0881d19 | done |
| S2-17 | #842 | 6fa9436 | done |
| S2-18 | #843 | 4688ab7 | done |
| S3-01 | #844 | 4e39b00 | done (Home count stays 30 days: terms would cost /home +1 over budget; asked on #844) |
| S3-02 | #845 | 1639d4c | done |
| S3-03 | #846 | eddb20a | done |
| S3-04 | #847 | c2dc6dd | done |
| S3-05 | #848 | f07a412 | done |
| S3-06 | #849 | 6e65cbd | done |
| S3-07 | #850 | a460d89 | done |
| S3-08 | #851 | 2fba665 | done |
| S3-09 | #852 | 31d0b26 | done |
| S3-10 | #853 | — | skipped: request budget; needs backend B-5 (enrolled-only accounts filter) |
| S3-11 | #854 | b04cec9 | done |
| S3-12 | #855 | c6c4840 | done |
| S3-13 | #856 | 29493e0 | done |
| S3-14 | #857 | 28d86aa | done |
| S3-15 | #858 | 332b6ad | done |
| S3-16 | #859 | 0a32d2f | done |
| S3-17 | #860 | 2c74eb8 | done |
| S3-18 | #861 | 9cdc86b | done |
| S3-19 | #862 | d4620e5 | done |
| S3-20 | #863 | f4a93a0 | done |
| S3-21 | #864 | 4e7023a | done (the school-day attendance budget, 52, was handed to S4-03 per HQ) |

**S3 tagged `v1-closeout-s3` (local) on 4e7023a; origin/main merged in 5bfe3d4.**

| S4 | Issue | Commit | Status |
| --- | --- | --- | --- |
| S4-03 | #867 | f7be16f | partial: Attendance tab reads one `sections/summary` plus the overview, with absentees on demand (52 → 23 reads on a school day; budget spec pinned to Monday 2026-12-07). Gradebook tab blocked: the summary's gradebook lacks blank, zero-on-everything and entered/ready counts (named on #867) |
| S4-01 | #865 | 6144d46 | done: current year and school configuration read under one shared key each with one 10-minute stale time; the second read per route is gone on /academics, the classroom tabs, /people, /people/staff and /calendar |
| S4-04 | #868 | f323c0d | done: the Students list reads no family on its own |
| S4-02 | #866 | e2d8868 | done: each People route reads only what it shows (/people 17 → 15, /people/staff 16 → 14) |
| S4-05 | #869 | 7eb546c | done: result cards are read only where their counts show |
| S4-06 | #870 | aa83d9e | done: Finance overview reads summaries, never drains (42 → 15) |
| S4-07 | #871 | 6b14070 | partial: Accounts 40 → 14, Fee structures 27 → 13, Bill students 33 → 19. Billed per fee, Never billed and fee Delete wait for a per-fee usage summary; the many-students drafts notice waits for a status on the bulk preview's duplicates (named on #871) |
| S4-08 | #872 | 890d86f | partial: Invoices list uses server filters and one page of 50 (27 → 16); headline from the dashboard summary. Month strip, Due/Issued tabs and filter counts wait for an invoice totals endpoint (B-4, named on #872) |
| S4-09 | #873 | 0b3abaf | partial: every budget lowered to its measured count; shell boot is 10. Nine routes stay above 15, each listed on #873 with its remaining calls and backend ask, so #633 stays open |

**S4 tagged `v1-closeout-s4` (local) on 0b3abaf; origin/main had nothing new to merge.**

| S5 | Issue | Commit | Status |
| --- | --- | --- | --- |
| S5-01 | #874 | 2674669 | done: terms and their exam week are added and edited in the year planner. Delete term retires the period (`isActive: false`) because there is no grading-period DELETE handler yet (backend Wave A) |
| S5-02 | #875 | a0189d4 | done: holidays and breaks are listed, added, edited and deleted in the planner |
| S5-03 | #876 | a7a1d4a | done: the calendar shows a term's exam week as its own row, never under the term's name |
| S5-04 | #877 | 806e512 | done: bell sets are added, renamed, made default and deleted on Periods and bells |
| S5-05 | #878 | 4e81204 | done: one period editor for class-period sets and bell sets |
| S5-06 | #879 | 9080783 | done: the school week is the P-8 week panel (side panel on tablet and desktop, sheet on phones) |
| S5-07 | #880 | 1c9d013 | done: a year being set up is opened and made current from the planner header |
| S5-08 | #881 | fb60dcb | done: the next year starts from the planner with a rollover preview |
| S5-09 | #882 | 8e68b9c | done: a captured-write e2e spec checks every planner write's payload; /academics/setup/year budget is 15 (owner OK) |
| S5-10 | #883 | a5125b1 | done: the old school year planner and calendarHomes are deleted; the year-end flow is kept |
| S5-10 follow-up | #883 | b764988 | done: Close the year sits in the planner header (desktop button, phone status row) for a current year, shown to people who can promote (`grades:edit`) or close enrollment (`enrollment:edit`), per HQ |
| e2e | — | a1b98b9 | every e2e test starts in English unless it asks for Nepali (the mocked workspace locale is ne-NP, and the language read raced it) |
| e2e | — | 7c1bd34 | phone planner and periods specs follow S5; the sign-out read polls past its redirects. attendance-phone and marks-phone also fail on the S4 tip (0b3abaf), so they are not S5; they go to the e2e repair track |

**HQ decisions on #976 (pre-merge fixes)**

| Item | Issue | Commit | Status |
| --- | --- | --- | --- |
| Decision 4a | — | 308748a | done: Payments search, desktop and phone, finds a payment by every invoice it paid (family payments matched only "2 invoices" before) |
| Decision 4b | — | 2088a2f | done: the Gregorian date field is 16px on phones (no iOS zoom) and its label points at it |

S6 onwards goes on a follow-up PR (HQ decision 3), stacked on #977, which is stacked on #976.

| S6 | Issue | Commit | Status |
| --- | --- | --- | --- |
| S6-01 | #884 | 8e5e83f | done: page kit band, summary line and the visible page title |
| S6-02 | #885 | 4e94e7b | done: one To fix column; each item applies its filter, and a flag with an unknown count is hidden |
| S6-03 | #886 | 1eb34b8 | done: ListSpec / FieldSpec map one list onto card slots and table columns |
| S6-04 | #887 | 29c12f4 | done: list state lives in the URL; a new search aborts the read in flight |
| S6-05 | #888 | 985c303 | done: list rows are real links (Exams, Invoices, Accounts) |
| S6-06 | #889 | 491c05a | done: 25-row pager with 25 / 50 / 100, Show 25 more on the phone (opt-in) |
| S6-07 | #890 | e755fad | done: Quick look beside the table from 1280 px, above it below; Payments uses it |
| S6-08 | #891 | 18862f5 | done: selection: page first, then Select all N, sent as a scope on server-paged lists |
| S6-09 | #892 | 6ec50a8 | done: one ListState for loading, empty, error, filtered-empty and no permission. axe-core (dev only, HQ-approved) now runs on every state and page-kit part in 2248988 |
| S6-10 | #893 | b3553e8 | done: overview kit: the band is the hero, column actions, panels, link rows |
| S6-11 | #894 | 6dd265f | done: scale strip: tiles to 12, grade rows of squares above |

| S7 | Issue | Commit | Status |
| --- | --- | --- | --- |
| S7-01 | #895 | b15a49a5 | done: one persona-places config feeds the dock, the rail and the sidebar |
| S7-02 | #896 | e91b0011 | done: 768–1023 px shell: top bar and a 68 px icon rail of the persona's places |
| S7-03 | #897 | d1c3f24b | done: tablet lists drop priority-3 columns; secondary actions sit behind More |
| S7-04 | #898 | 64810352 | done: edits open as a right-side panel from 768 px and a sheet on phones; confirmations stay centred |
| S7-05 | #899 | b061ccbf | done: desktop sidebar per persona with lit-item rules; the principal has no Finance place |
| S7-06 | #900 | 20c91d78 | done: account menu in three groups: You / This school / Organization |
| S7-07 | #901 | a687581b | done: the breadcrumb replaces the in-page back link from 768 px |
| S7-08 | #902 | 8f89cc6f | done: one visible h1 on every core page at 375, 820 and 1280 (new @smoke spec) |
| S7-09 | #903 | 57abb2e3 | done: Needs you badges on the rail and the sidebar |
| S7-10 | #904 | e08e5c16, a75430ce | done: Classrooms everywhere; the admin's four-place Academics dock keeps Classes, which is the only label that fits at 375 px |
| S7-11 | #905 | 51a53650 | done: Settings hub and Calendar chrome in the new shell |

| S8 | Issue | Commit | Status |
| --- | --- | --- | --- |
| S8-01 | #906 | a6f7e1e7 | done: Payments on the list board: spec columns, 25-row pager, To fix, Quick look |
| S8-02 | #907 | 416d06f8 | done: Students on the list board. "N of M classrooms taken" and the phone's today pill are left out (no field on the list read) |
| S8-03 | #908 | 64c6b75d | done: Staff on the list board; To fix keeps the five existing flags (`?flag=` links depend on them) |
| S8-04 | #909 | b796ae39 | partial: Invoices on the list board, band shows a whole percentage. Month filter blocked: the invoices endpoint has no due/issue date range |
| S8-05 | #910 | eb3e7614 | partial: Student accounts on the list board. Late-age To fix blocked: no late-age filter or per-account oldest overdue days |
| S8-06 | #911 | a3f10dd5 | done: Classrooms on the list board, no sideways scroll at 820. "N of M present" left out (no policy-applied present count) |
| S8-07 | #912 | 5c37586c | done: Exams on the list board |
| S8-08 | #913 | 35ed8ffd | done: Leave on the list board, waiting requests first |
| S8-09 | #914 | 3f6e0097 | done: Users & access paged by the server (`limit` + cursor), nothing drained |
| S8-10 | #915 | bc542614 | done: Student record opens on Today, then This term. The room is left out (no field on the profile) |
| S8-11 | #916 | d256ed10 | partial: Receipt view on the board. "Paid by · relation" blocked: no payer on the receipt or payment |
| S8-12 | #917 | bbb78caa | done: Take a payment and Bill students in the page kit |
| S8-13 | #918 | 8f76911f, 8cddf797 | done: dead list/receipt leftovers deleted; every list toolbar is the kit's ListToolbar (grep: no page-local list toolbar left) |

| S9 | Issue | Commit | Status |
| --- | --- | --- | --- |
| S9-01 | #919 | cdc68559 | done: tablet and desktop Today frame (band with the page's h1, picture strip, columns, Needs you); phone and wide read the same hooks |
| S9-02 | #920 | 1e65a3e9 | partial: accountant Today on wide widths. "May be paid twice" and "never paid" left out (no count fields on the dashboard summary) |
| S9-03 | #921 | 20b8f1de | partial: admin and principal Today on wide widths. Staff total, principal "Staff away" and Coming up left out (no source among Today's reads) |
| S9-04 | #922 | 9baa0c47 | partial: teacher Today on wide widths. "Marks to enter" and "Your students" left out (need per-teacher endpoints) |
| S9-05 | #923 | 414c94f5 | done: done state only when every roll is complete; 90 % line from the shared attendance target |
| S9-06 | #924 | a5dcd3ad | done: staff navigation says Today; students and parents keep Home |
| S9-07 | #925 | 2f203c3b | done: staff dashboards and their widget set deleted (130 keys; dead keys stay at 1819) |

| S10 | Issue | Commit | Status |
| --- | --- | --- | --- |
| S10-01 | #926 | 37162efa, b7d7a1c4 | done: one Academics overview at every width (tiles up to 12, grade square rows above); the Classrooms Attendance tab redirects to it; 3 blocking reads |
| S10-02 | #927 | 871684f3 | done: Finance overview with the owed hero and money bar from `owedSummary()`; a malformed summary leaves owed out; reads 5 → 3. "Paid twice?" and "Never paid" left out (no count fields) |
| S10-03 | #928 | accfb0b1 | done: People staff room; In today links `/people/attendance`; no "Coming soon" stand-ins left on desktop People |
| S10-04 | #929 | f5a4b0a9 | done: Curriculum and Agreements with a visible head and a back link to their overview |

**Close-out integration on #978.** p2u, p2a and p2f-final were cherry-picked; #977 was merged in (bringing #976 and #980); #982, #979 and #981 were folded in.

| Item | Issue | Commit | Status |
| --- | --- | --- | --- |
| p2f-final | #853 | 64cc51a9 | done: Student accounts default to enrolled students (S3-10 above was skipped; now done) |
| p2f-final | #854 | b842e957 | done: the desktop counter shows the payer's last 10 payments |
| p2f-final | #871 | 11620a07 | done: Fee structures billed per fee; Bill students drafts notice from the server |
| p2f-final | #872, #909 | 337dc4c2, c3e47a52 | done: Invoices month strip, Due/Issued, chip counts and the month filter from `invoices/totals` (S4-08 and S8-04 partials closed) |
| p2a | #867 | a63a3e16 | done: Gradebook from the sections summary; `?tab=gradebook` budget 16/16/16 replaces `?tab=attendance` (pre-approved) |
| p2a | #873 | 73efb529 | done: the ledger brings its blocks and day names (/calendar 21/17/17 → 16/14/14) |
| p2a | #921, #928 | 405a826e | done: staff count on Today; pending status change on the profile |
| Loose end | — | d2eb6cd6 | done: the Leave quick look shows a real staff ID, never the record UUID |
| Loose end | #921 | 90c5caf7 | done: the phone profile shows a pending status change |
| Loose end | — | bb7ef0d1 | done: All year stays in view at 820 (the month strip's All cell is pinned) |
| Loose end | — | — | backend-bound: Payments drains the school's payments in pages of 200 (`useSchoolPaymentHistory`). The list API has no date range, and the month strip, day groups, method chips and twin check are counted from every payment. Needs `from`/`to` on `GET /finance/schools/:s/payments` plus month and method totals |
| Merge fixes | #976 QA P1-1, P1-3, P1-7 | e0bf69be, 846bbe7a, 9b0c3cb1 | done: #980's fixes carried onto #978's components |
| S11 (#982) | #930–#935 | 771fbbf0 … 4a45b41b | folded. HQ audit: one "Mark for <student>" key (`examModule.marks.cellAriaWhole`, `formatNumber(full)`); `p5.marks.cellAria` deleted (b076f07d) |
| S12 (#979) | #936–#941 | 61004b91 … 20634544 | folded. HQ audit: `/schools` shows a loading state, never null (1aa2bf31) |
| S13/S14 (#981) | #946–#949, #953, #957, #967, #968 | a6d6f23d … c2fc7ff7 | folded |

| S13 | Issue | Commit | Status |
| --- | --- | --- | --- |
| S13-01 | #942 | 72703eff | done: one tone per status for attendance and exams |
| S13-02 | #943 | 41e46af3 | done: one tone per staff status on every width |
| S13-03 | #944 | a88de99a | done: an overdue invoice is danger on a phone held either way |
| S13-04 | #945 | b0822acb | done: the phone school status is the shared StatusBadge |
| S13-05 … S13-08 | #946–#949 | (folded from #981) | done |
| S13-09 | #950 | a1486009 | done: missing error and empty states |
| S13-10 | #951 | f9e81f75 | done: `presentation="auto"` on the shell dialogs |
| S13-11 | #952 | 7740124e | done: `presentation="auto"` on the finance dialogs. Follow-up: 12 hand-rolled finance dialogs keep their own frame (not on Modal); listed for V1.1 |
| S13-12 | #953 | 519c1431 | done (folded): in-app ConfirmSheet replaces `window.confirm` |
| S13-13 | #954 | e8cc6a6a | done: phone gaps on school attendance and Access (cards by default on a phone) |
| S13-14 | #955 | 1516613c | done: student search waits 300 ms and cancels stale reads |
| S13-15 | #956 | 589a61ee | done: no fixed widths on phone forms and search pills |
| S13-16 | #957 | 281ee46d | done (folded): Nepali copy for the previous-dues refusals |
| S13-17 | #958 | 8bb8b451 | done: StickySaveBar on staff attendance, the staff form and MoneyPanel |
| S13-18 | #959 | 09849e8f, 1de937dd | done: a phone invoice row opens the invoice |

| S14 | Issue | Commit | Status |
| --- | --- | --- | --- |
| S14-01 | #960 | b31c1714 | done: axe ratchet on 16 core routes at 375 and 1280; seeded at 142 label-content-name-mismatch and 14 color-contrast nodes |
| S14-02 | #961 | f5896d53, 85f99712, a173441a, fee56d3f, ab3b4a1c, 18534d6b | done: baseline empty (0 nodes). Initials drawn as CSS content, words kept apart in names ("11 Below 90%"), chip counts at full contrast, outside-month days on `--text-tertiary` |
| S14-03 | #962 | 8de78842 | done: 13 `ne` academics strings in Devanagari digits; a test fails on ASCII digits outside placeholders and a 22-key reviewed allowlist |
| S14-04 | #963 | c527bbde | done: reduced transparency drops every blur; the a11y ratchet runs in dark too (one finding fixed, baseline empty in light and dark) |
| S14-05 | #964 | ae452814, 0e5da32e, 2e2b6a1c, 714626bb | done: 56 visual baselines (14 routes × 375/1280 × light/dark), rendered on the GitHub runner (fonts rasterise ~2 % apart elsewhere); the spec waits out skeletons and staged loads. `visual-regression.yml` builds the mocked e2e bundle; Visual Regression green on #978 |
| S14-06 | #965 | 697bf36f | done: 68 smokes (17 core routes × 4 personas); the curriculum Courses mock (`courses/usage`) added |
| S14-07 | #966 | 065dd0a8 | done: `pnpm bundle:budget`. 89 chunks, 2219 KB gzipped (main: 2302.7 KB), largest 370.3 KB, 5 over 150 KB (recharts + SheetJS now one 209 KB chunk; SheetJS was in three) |
| S14-08 | #967 | 0e40dc9e | done (folded) |
| S14-09 | #968 | c2fc7ff7 | done (folded) |
| S14-10 | #969 | 363517c4 | done: [RELEASE.md](RELEASE.md) (what changed, legacy URLs, backend gaps, baseline vs now, final crawl). Live internal-dev crawl: PENDING OWNER / BROWSER QA. #978 stays Draft; the owner marks it ready |
| Escalation | X5 | — | accepted as built (HQ visual audit): the root frame keeps its trailing upright, e.g. `[Curriculum]` on Academics |

**Independent review fixes (HQ Q5–Q7).** A fresh-agent review of Phase 3 for quality, maintainability and reuse; HQ chose what to fix now.

| Item | Commit | Status |
| --- | --- | --- |
| R1, R2 | dab6700b | done: one `initialsOf` and `<Monogram>` in packages/ui (five helpers, six copies gone). A lone Avatar is an image named for the person; `decorative` on the 58 call sites that write the name beside it. axe still 0 in light and dark |
| R3, R5 | 13a78cf2 | done: `e2e/fixtures/core-routes.ts` (SCHOOL_DAY, BUDGET_ROUTES, CORE_ROUTES = the 16 budgeted pages, `settle()`); every core-route spec reads it. The a11y ratchet settles instead of waiting 800 ms |
| R3 fallout | 97acc30e | done: Fee structures, newly under the page-title check, gets a visible h1 at 820/1280 (the head row's label; no pixel change) |
| R4 | d7c5856a | done: StickySaveBar `layout="inline"`; the staff form and staff attendance drop their child-selector overrides |
| R8 | d9c837f3 | done: `bundle:budget --write` refuses a raise without `--force`. The check runs after the builds CI already makes (ci.yml e2e job, visual workflow, Cloud Build e2e); no PR workflow builds the app on every push today (DR-035) |
| R9 | cbd0751f | done: a blocked Record button is muted again and described by its reason (StickySaveBar action `tone: 'secondary'`, `describedBy`) |
| Q7 | 2efc7832 | done: persona smokes tagged `@persona-smoke` (64 = 16 routes × 4); `pnpm test:e2e:persona`; still in the `full` project. Local `@smoke` is 137 |
| Test race | f86ba4a8 | done: rbac's invoices check accepts "All" with its count |
| R6 | — | deferred to V1.1: persona error screens matched by English text (use locale keys or a test id) |
| R7 | — | deferred to V1.1: one shared debounce hook (finance imports one by a deep path; academics has its own) |
| X5 | — | accepted as built (HQ visual audit) |

### Final polish (HQ release-prep pass)

| Item | Commit | Result |
| --- | --- | --- |
| Fee structures at 375 px | 3af18df8 | `PulseBand stack`: the band's columns sit one under another below 640 px, so full amounts never collide or clip; the phone head row says only the year (the frame names the screen) |
| Phone dock "Classes" → "Classrooms" | 4d3fdc6e | Level-2 Academics place reads `phoneTabs.classrooms` (S7-10, #904). "Classrooms" was 1.7 px too wide for a 375 px dock in `en`, so the active pill's sides match an inactive tab's (11 px) and its icon sits 4 px from the name: widest dock now 372.7 px (`PhoneDock.width.test.ts`) |
| X5 | — | accepted as built (HQ visual audit) |

## Round 4 (CEO live review C-01..C-12, D-1..D-4; backend shoaibrain/edforge#1628)

Contracts: `@aibrains/shared-types ^0.114.2` (zod stays `~3.24.4`). Every new
field is feature-detected: a missing figure is left out, `null` reads as
unknown ("—"), never 0. Request budgets went down or held; one new row,
`/home#principal-teacher`.

### Phase 0 and Batch A

| Item | Commit | Status |
| --- | --- | --- |
| Round 3 P1-2 exam types send the school | bbd65317 | done |
| "Attendance", never "roll call" | a51ea22e | done (storage keys kept, so offline drafts survive) |
| No developer notes in the UI | c00e9949 | done, with a grep test that fails if they return |
| Bigger list pages | 85d58081 | done |
| Real-scale fixture (13 grades, 116 classrooms, 610 students) + PrincipalTeacher | 1ec2fa98 | done; budgets checked at both sizes |
| Today's jobs model | 6ba4b928 | done |
| A1 C-10 sidebar folds | dbb5c132 | done |
| A9 C-09, D-2 calendar full width | 5f0acf7d | done |
| A8 C-07 People overview | 84a19c42 | done |
| A6 C-02 Your profile | 2d8a5d79, 5dfff0e0, c3b47dbf | done |
| A7 C-04, C-12, D-3 School profile | 4e64909c | done |
| A4 C-08 Finance charts, Family agreements | 23cd0525, a2661b55 | done |
| shared-types 0.114.2 | 44d80701 | done |
| A3 Academics overview by grade | 8950e6b4 | done |
| A2 C-01 Today from jobs | 5f845ad9 | done; `/home#principal-teacher` budget row |
| A5 Families unified | 8ece7191 | done (`source: 'contact'` and `'projection'` guardians; FAMILY_CONTACT_REQUIRED) |

### Batch B (R4B stories)

| Story | Commit | Status |
| --- | --- | --- |
| R4B-1, R4B-11 dated timetable with cover | 6b0f50f7 | done: "Your classes today" from `sections?view=timetable&teacher=me`; times and cover from the dated bell |
| R4B-2 teaching summary | 2365f076 | done: Home's year classrooms come from `sections/summary?include=classwork` in place of the paged sections list (same count); Needs you names classrooms with no classwork this term (leaders: the school's; a teacher: their own). Unknown shows nothing |
| R4B-3 absent + guardian contact | 70b29ae1 | done: a leader's Today has "Students to follow up", read from `attendance?status=absent,late&include=guardianContact` only on "Show who" (it holds families' phone numbers), so Today's own reads are unchanged |
| R4B-4 backlog window | efacecb9, 928d976e | done: School profile › Attendance rules (admin and Principal); "Past days not marked" on the Academics overview, where the old attendance board lands (`/academics` 17/17/17 of 18/19/19). 503 ATTENDANCE_BACKLOG_UNAVAILABLE says the days can't be checked |
| R4B-5 money | d8444a6e, 9a7048c6 | done: Collected by school month (only from a school-month server), due later / due today, and Late (families to contact) on Student accounts in place of the list read |
| R4B-6 profile | 17a68410, d4bde627, ca4871d8 | done: two-step unknown, Nepal address + landmark, photo (presign → PUT → complete, remove) |
| R4B-7 logos | d741857a | done: fetched with auth and `Accept: image/*`, object URL revoked on unmount, cached by `?v=`; Monogram on 404 |
| R4B-8 archive / purge | 4121e34e | done: archive, restore, archived list, delete after the dry-run counts |
| R4B-9 calendar | ad8b2434, 35bc1d71 | done: exams, fee due dates and staff leave from the one ledger read (`null` layer named as not loaded); subscribe dialog (link shown once, new link, turn off) |
| R4B-10 document colour | — | backend only |
| R4B-12 exam types without `schoolId` | — | nothing to do (bbd65317 already sends it) |
| Error codes | f3f5b003 | done: BELL_SCHEDULE_IN_USE, CLASS_PERIOD_IN_USE, CONTACT_REPEATED_ON_STUDENT, FAMILY_CONTACT_REQUIRED (with SCHOOL_ARCHIVED, SCHOOL_PURGE_REQUIRES_SETUP, CONFIG_* and CALENDAR_FEED_FORBIDDEN in their stories). LEAVE_SUBSTITUTE_INVALID has no caller yet (no substitute picker); ATTENDANCE_BACKLOG_UNAVAILABLE in 928d976e |
| e2e mock + schools order race | dccf40b0 | done |
| Round 4 docs | this commit | done |

Checks at dccf40b0: typecheck and lint clean; vitest 890 files, 7473 tests;
e2e 435 passed locally (request budget at both sizes, a11y, finance, shell,
people, academics, personas, parity, legacy URLs); `bundle:budget` within
(83 chunks, 2221.4 KB gzipped); `pnpm install --frozen-lockfile` clean.
Signed-in baselines: refreshed in one CI run (see #978).

Checks at 70b29ae1 (R4B-2, 3, 4): typecheck and lint clean; vitest 893 files,
7495 tests; e2e request budget at both sizes (`/home` 15/16/16,
`/home#principal-teacher` 16/18/18, `/academics` 17/17/17: none raised),
a11y, personas, schools, shell and academics specs green locally.
