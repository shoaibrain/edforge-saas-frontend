# Live HIG fidelity audit: the 1 Dec 2026 drop

Audited `main` @ `3b2bd196` live on `edforge.app`, 1 Dec 2026 (16 Mangsir 2083), on the internal-dev test tenant as an organization admin. Covers B1 People (#730), A1 Settings (#733), A2 Today and Schools (#734) and A3 Finance (#735), compared with the round 3–6 boards (#726) and the HIG system (#720).

**Revision 2:** L-06 and L-09 corrected after Lane A's review: L-06 no longer changes the breakpoint, and L-09 is a test-data issue.

**Sizes walked:**
- 390 × 844 and 360 × 740;
- 727 × 400 landscape;
- 820 × 1180 iPad portrait;
- 1024 × 768 and 1440 × 900.

Each was checked in light, dark, English and Nepali.

**Writes on the tenant:** the test account's appearance and language preferences were changed for the check, then set back to Light and English. Nothing else was written.

**Not covered:** B2 (#736, not merged when walked) and anything behind other roles. Screens were walked in the browser's device emulation, not on hardware.

---

## Must-fix

Wrong data, a broken flow or a broken string that a principal would notice in the first minute.

| # | Where | What's wrong | Fix |
| --- | --- | --- | --- |
| L-01 | Today vs Finance, same school selected | Today says **NPR 38.3 lakh collected, 40.7 lakh overdue**; Finance › Overview says **5.7 lakh collected, 32.8 lakh overdue**; desktop Home says owed **2.6 crore** with 40.7 lakh overdue. Nothing says which scope (organization or school) or which year each figure covers | Each money figure states its scope in its label ("This school · 2083" or "All 16 schools · 2083"), and Today and Finance read one source for the same scope. Until they agree, show only the Finance figure on Today |
| L-02 | Finance phone caption (`payments.json:3646`, `"caption": "year {{year}}"`) | Renders **"year 2083"**: lowercase and missing the school name. Nepali shows "वर्ष २०८३" | "{{school}} · School year {{year}}", matching the People and Today captions |
| L-03 | Finance in Nepali | Amounts render as **"रू 5.7 lakh"**, "2.6 crore": Latin digits and English units inside Nepali text | Format with the locale: रू ५.७ लाख, २.६ करोड (`formatCurrency` with `ne-NP`, numerals and lakh/crore words) |
| L-04 | People › "In today · 19 of 19 staff" (`PhonePeople.tsx:112`) | With staff attendance off, the row opens the staff list filtered to `chip=leave`, which shows **"No one matches these filters"**. The row promises who's in today and lands on an empty filter | When staff attendance is off, the row reads "Staff · 19" and opens the unfiltered list. "In today" appears only when attendance is on |
| L-05 | Phone landscape 727 × 400, Nepali | The page title collapses to **"वि…"** next to the inline tabs; the title is unreadable | In compact height, drop the title from the top bar and keep the large title in the content, or give the title a minimum width before the tabs |
| L-06 | iPad portrait 820 × 1180 | Gets the desktop page with the icon rail and 12 px text: the People overview is dense, with four legend dots per bar and tiny tap targets | **Corrected:** keep the desktop shell at 768–1023 (implementation plan §2.2; the middle row of §10.4 applies only to the calendar's own layout). Fix density instead: body text ≥ 15 px, tap targets ≥ 44 px, one legend line instead of a dot per series. Shell pages: Lane A (#742). People overview: Lane B |
| L-07 | Desktop Home greeting (`dashboard.json:83`) | **"Good Morning, Shoaib Rain"** at 21:50 Nepal time, with a capital M | Use the school's time zone for the greeting and sentence case, as `lib/greeting.ts` already does on phones |

## Should fix next (P1)

| # | Where | What's wrong | Fix |
| --- | --- | --- | --- |
| L-08 | Today, phone | The pinned "Attendance 3/10" strip repeats the hero card right under it, and section headers slide under it | Show the strip only after the hero has scrolled away |
| L-09 | Today title | Shows **"dev-pabson-school"** while the selected school is Scoggins Middle School | **Corrected: not a code bug.** Today correctly shows the school's short name, and on internal-dev that field holds a slug. Fix the test data in School profile; no code change |
| L-10 | Today "Also now" and Finance "Needs you" | Rows arrive in two waves: a list renders, then items appear, disappear or reorder. One reload showed "Your two-step sign-in is off", the next didn't. Finance showed no "Needs you" at 390, then 42 and 213 at 360 | Hold the section on a skeleton until every source has answered, then render once. Keep a stable order |
| L-11 | Finance tab on first open | A blank white page with a small inline "Overview ▾" title, then the large title pops in | The same skeleton as the other tabs (large title, search, two cards) |
| L-12 | Full-page reload, dark mode | The ABC splash and page background are light before dark mode applies: a white flash | Read the stored appearance in the inline boot script and set `data-theme` before first paint |
| L-13 | Preferences, dark | The selected segment (Dark, नेपाली) is **darker** than the track, so the choice barely shows | In dark, the selected segment is lighter than its track (HIG segmented control) |
| L-14 | Preferences on desktop | The three appearance buttons have **no accessible names** (screen readers announce "button") | Label them Light, Dark, This device |
| L-15 | Segmented controls (language) | The selection takes about a second to move after the tap while the language loads | Move the selection at once; load strings after |
| L-16 | People caption, 390 and 360 | "Scoggins Middle School · Tuesday, 16 Mangsir 2083" wraps to two lines | One line: truncate the school name first, and drop the weekday under 400 px |
| L-17 | People › Teaching load | Heading **"0 teachers teach 20 or more periods a week"** leads with a zero; the bars count 1 teacher of 19 staff, with 10 "without a classroom" | Heading states the real picture ("1 of 19 teachers has a timetable"); hide the bars until timetables exist |
| L-18 | Nepali, Today | "34 निमन्त्रणाको…" uses a Latin 34; "फलोअप" is a transliteration | Devanagari numerals everywhere in `ne`; "पछ्याउनुपर्ने" or similar from the glossary |
| L-19 | Finance desktop at 1024 | Month labels truncate to "Bai… Je… As…"; figures stay "—" for more than 6 seconds while every open invoice is drained | Short BS month labels from the CK-02 table; FN-01 due summary (shoaibrain/edforge#1603) removes the drain |
| L-20 | Account sheet | "16 schools in your organiza…" truncates | "16 schools" alone; the sheet already says the organization |

## Defer

| # | Where | Note |
| --- | --- | --- |
| L-21 | Schools hub | "Coming" rows ("Plan one curriculum…", "Share fee structures…") look tappable but aren't. HIG: leave unavailable features out of primary lists, or move them to one footer line |
| L-22 | Schools hub | Only the selected school shows attendance; the others show no line at all, so "no data" and "not open" look the same |
| L-23 | Settings | "Sign-in & security" and "Calendar & terms" use "&"; the account sheet says "and". "Calendar & terms" goes away with ST-01 |
| L-24 | Preferences | Appearance help text "Mint page with white panes" describes colours, not the choice |
| L-25 | Desktop Home | The attendance trend chart fills half its card's height and leaves empty space below |
| L-26 | Desktop Finance | Three action buttons in three tints (blue, brown, teal). Decision 12 keeps teal for actions; the others become plain buttons |
| L-27 | Sign-in and security, phone | No large title (only "‹ Settings" and a lead line), unlike every other Settings page |

## What held up

- **Settings, phone:** grouped list, values on the right, footers. It matches G1.
- **Preferences:** the segmented controls (G2), Nepali strings and the BS date order all work.
- **Dark mode:** mostly correct. Status colours (amber overdue, red urgent) keep contrast, and the teal action becomes a light fill with dark text.
- **Tab bar:** stays correct across Today, Schools, People and Finance, with its labels in Nepali.
- **Empty states:** a filter with no results shows a clear action ("Remove filters").

## Suggested owners

- **Lane A:** L-01, L-02, L-03, L-05, L-06 (shell pages), L-07 (all in #742); then L-08, L-10 to L-16, L-19, L-20.
- **Lane B:** L-04, L-06 (People overview density), L-17, plus L-18 for the People strings.
- **Backend:** L-19's drain via FN-01, already in shoaibrain/edforge#1603.
