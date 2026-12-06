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
| S4-09 | #873 | this commit | partial: every budget lowered to its measured count; shell boot is 10. Nine routes stay above 15, each listed on #873 with its remaining calls and backend ask, so #633 stays open |
