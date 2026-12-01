# EdForge phone colour: independent review and proposal

30 Nov 2026. Inputs: the HIG Color notes (`hig-color-notes.md`), `docs/design/edforge-apple-hig-system.md` (§1.5, P2, §10.4, §11.4, §11.8, §11.17, §11.18), the 24 round 3 screens and their sources, `packages/theme/src/base.css`, `packages/ui/src/hooks/useV2ChartColors.ts`.

How the numbers were made: every ratio below is WCAG 2.x relative-luminance contrast. Colour-blind checks simulate full protanopia and deuteranopia (Machado et al. 2009) and measure OKLab ΔE; I treat ΔE ≥ 0.10 as "clearly different" and ≤ 0.05 as "confusable". The scripts are listed in the appendix.

---

## 1. Verdict

The current one-tint system is right in principle (calm neutrals, one action colour, red/amber/green for status only), but as built it fails "playful" and only half meets "intuitive": teal does every job (buttons, links, selection, rings, bars, sparklines, SABER bars, the benchmark dot, avatars, info chips), so colour no longer tells you what you can tap, which part of the school a number belongs to, or where to look first. The crayon palette fails as app UI for the opposite reason: three of its six hues sit on top of status (gold is 6° of hue from the overdue amber, the red crayon is the danger red at ΔE 0.04, orange is a warning colour), and its teal is the action tint (ΔE 0.04). Its pastels are within ΔE 0.01–0.04 of the status chip backgrounds and turn white in sunlight, and orange and gold reach only 2.7:1 on white. My recommendation: keep teal for actions only and status hues for status only, and add three area hues chosen away from status (violet Academics, blue Finance, plum People) for wayfinding tiles, each area's own data and the Today card, never for actions or status.

---

## 2. The system by role

**The rule in one line:**

- Teal means you can tap it.
- Red, amber and green mean status, always with a word.
- Violet, blue and plum say which part of the school something belongs to.
- Everything else is neutral.

| Role | Tokens | Use colour for | Colour is forbidden on |
| --- | --- | --- | --- |
| **Accent / action** | `--tint`, `--tint-pressed`, `--tint-soft` + `--tint-ink`, `--on-tint` | Filled primary button (colour the background, not the text: HIG). Links, nav-bar text buttons, toggles on, the selected tab, focus ring. Tinted secondary buttons (`--tint-soft` with `--tint-ink`, one per group). The account avatar button. | Data marks of any kind (rings, bars, sparklines, SABER segments, the year strip, benchmark markers). Status or info chips. Avatars. Highlighting a non-interactive row or bar. Headings and body text. |
| **Backgrounds (grouped set)** | `--background-primary` (page), `-secondary` (cells, cards), `-tertiary` (search field, segmented control, pressed row, neutral chip), `-elevated` (sheets) | The neutral grouped hierarchy only. | Per-area page washes, full-screen colour, coloured nav or tab bars. |
| **Labels** | `--text-primary`, `-secondary`, `-tertiary`, `-disabled` | Primary for anything a principal must read outdoors (every key number). Secondary for meta lines. Tertiary only for placeholders and footnotes, never for data. | Tint for non-interactive text. Area ink for body text (it is allowed only for the Today card headline). |
| **Separators** | `--separator` (hairline, decorative), `--border-primary` (control border, ≥ 3:1) | Hairlines between rows; the border of every text input. | Separator colour as text or as an input border (the void-reason field uses `#C9D2CF`, 1.54:1). |
| **Status** | `--state-{success,warning,danger}-{fg,bg,mark}`, `--on-state-*-mark`, `--state-neutral-mark` | See the severity table below. Every status carries a word or a glyph. | Decoration, area identity, SABER levels, progress that is merely incomplete, missing data treated as danger. |
| **Info** | none: info folds into **neutral** (`--background-tertiary` + `--text-secondary` + glyph) | "Setting up", "Draft", "Scheduled", "Voided", "Left", "Not due yet". | Teal. Today `info = tint` makes a status chip ("Setting up", Organization.png) look the same as a tappable "Pin" capsule (AcademicsEdit.png). |
| **Identity / wayfinding** | `--area-{academics,finance,people}-{tile,mark,soft,ink}` | (1) A solid 28–32px **icon tile** with a white glyph, on rows and tiles that lead into an area *from a cross-area screen*: Today, the account/section sheet, the Schools hub, School health, the Settings root, search results. (2) That area's own **single-series charts, rings, progress bars and sparklines**. (3) The **Today moment card** surface (soft) and headline (ink) when the moment belongs to that area. (4) Empty-state illustrations inside the area. | Buttons, links, toggles, selection, focus, the tab bar and nav bar, status chips, body text, section headers inside the area (you already know you are in Academics), avatars, page backgrounds. |
| **Categorical chart series** | `--chart-cat-1…6` (1–3 are the area marks) | Charts with 2+ unordered categories: fee type, payment method, staff type. Direct labels plus 2px separators. At most 4 series on a phone (C-3); 5–6 only in full-size charts. | Ordered categories (grades, age buckets, days late): use the sequential ramp. Single-series charts: use the area mark. |
| **Progression / levels** | `--level-1…4` (one slate ramp, darker = higher), `--track` | SABER bars: the whole bar takes the step of the level reached, so a higher level is both longer and darker. The level word is in `--text-primary`; a level change is the only colour (▲ success-fg, ▼ warning-fg). | Status colours for levels (today Latent is red, Emerging amber, Established `--tint-ink`, Advanced green). Rings for levels. |
| **Rings** | area mark on `--track` | A share of a known whole for a task today (classes marked, fees collected of billed), in the task's area mark. When complete, a check glyph goes in the centre and the ring keeps its colour (no colour-only "done"). | Rubric levels, set-up progress coloured as data (use neutral), two same-coloured rings side by side meaning different things. |
| **Faces** | `--background-tertiary` + `--text-secondary` initials; the photo wins | Every person row (P9). | `--tint-soft` (it means "selected"; today it alternates with grey on most lists) and area colours. |

### Status severity: one meaning, one colour

The spec contradicts itself today:

- §10.4 says "red is absent, late or overdue".
- §11.4 makes overdue amber.
- The attendance control makes "late" amber.
- Invoices and Guardians make "12 days late" red.

The fix is to colour by meaning, the same way in every module:

| Tone | Means | Examples |
| --- | --- | --- |
| success | done, good news, better than before | present, paid, approved, all classes marked, level up, ▲ attendance |
| warning | needs attention soon, or partly done late | **late (attendance late, and fees 1–59 days late)**, due soon, pending, not marked after the deadline, needs cover, missing guardian or phone, level down |
| danger | missed, failed or lost; act now | absent, **60+ days late** (the school's ageing bucket), failed or rejected, a destructive action the person did not choose (G-10) |
| neutral | a state, not a judgement | not due yet, not marked *before* the deadline, draft, setting up, scheduled, voided, left |

This cuts red to the few things that are truly wrong. That helps with alarm fatigue (every school has overdue fees every day), with sunlight (one red per screen is findable) and with culture (§5).

### Area hues: decision and mapping

**Decision:** yes, areas get hues, but only three, chosen away from status, and only in the four places listed in the table above. The CEO's "no per-category hues" (§10.4, P2) was the right reaction to the crayon box, which collides with status. A non-colliding set restores the benefit the marketing cards show without breaking "colour still means something".

| Area | Hue | Covers | Why not the crayon hue |
| --- | --- | --- | --- |
| Academics | violet `#5C39A9` | attendance, classes, exams and marks, students, families, the school-year strip | (kept from the crayon box) |
| Finance | blue `#3F80D8` | fees, invoices, payments, accounts | Gold would make every finance screen look like a warning: finance is where the amber "overdue" lines live. |
| People | plum `#AB4B90` | staff, leave, staff attendance | Orange is warning. |
| Today / insight | no hue of its own | borrows the hue of the moment's area | Crayon teal is the action tint. |
| Settings, Organization, Platform | neutral grey tile | | Crayon red is danger. |
| Messages (later) | not assigned | | Add a fourth hue only after it tests apart from teal and status. |

### Today moment card

- **Retire the dark teal gradient** in the app (keep it for the splash screen, app icon and sign-in).
- The card becomes a light **moment card**: the soft surface of the moment's area, the headline in that area's ink, ring or sparkline in the area mark on a white track, a solid area tile beside the eyebrow, and the primary action as a filled `--tint` button.
- Mapping:
  - attendance open, attendance done, quiet day, marks due, results to publish and admissions → Academics;
  - fees fall due → Finance;
  - staff away → People;
  - set-up incomplete → a neutral white card with a grey tile.
- Expect violet on most mornings. That is fine: it teaches that violet means classes.

### Where the playful comes from

1. **Solid area tiles** on cross-area rows, in the style of the iOS Settings icons: small, saturated and paired with a glyph and a label.
2. **Colour in the data:** each area's rings, bars and sparklines in its hue. This is the Health and Fitness model, where colour lives in the content and the chrome stays calm.
3. **The pastel moment card**, which changes with the school's moment.
4. **Faces:** real photos bring more colour than any token.
5. **A completion moment:** the ring closes to a check, with a success line ("All 41 classes marked").

It does not come from tinted chrome, gradients, per-area page washes or tinted avatars.

### Spec amendments this implies

- **P2:** allow `--area-*` only through an `AreaTile` primitive and the chart hook; still forbid inline hues, `[#hex]`, Tailwind palette classes and `accent=` / `hue=`. Change "no per-module icon tiles" to "area tiles only on cross-area screens". `pnpm check:hig` must follow.
- **§1.5:**
  - Info is neutral, not tint.
  - Delete `--crayon-*`, `--accent-*`, `--sky-*` (the time-of-day bands repeat the crayon collisions) and `--today-*`.
  - Re-point `--area-*`, `GUIDED_ACCENT` (which still says "Finance gold, People orange") and `courseHue()` to the new tokens.
- **§10.4 and §11.4:** adopt the severity table above.
- **§11.17 rule "the level as a word, in the status colour of its level":** reverse it (see School health in §6).

---

## 3. Tokens

The names are the ones that already exist in `base.css`, so this is a value change plus a few additions (`-mark`, `-tile`, `--track`, `--separator`, `--chart-*`, `--level-*`). Values are hex here; `base.css` stores RGB triplets.

**Increased contrast:** apply the increased-contrast columns under `@media (prefers-contrast: more)` and under a `.contrast-more` class set by a Settings › Display "Increase contrast" switch. Check whether Android's high-contrast setting reaches Chrome's `prefers-contrast`; if it doesn't, the switch is the only way in.

**Targets:**

| Mode | Text | Non-text marks |
| --- | --- | --- |
| Normal | ≥ 4.5:1 | ≥ 3:1 |
| Increased contrast | ≥ 7:1 | ≥ 4.5:1 against the cell, ≥ 3:1 against the track |

Each cell below shows the hex value, then the ratio for the pair named in the last column.

**Backgrounds (grouped)**

| Token | Light | Dark | Incr. contrast light | Incr. contrast dark | Ratio measured |
| --- | --- | --- | --- | --- | --- |
| `--background-primary` | `#F2F4F3` 11.81 | `#0E1312` 15.69 | `#ECEFEE` 14.43 | `#070A09` 18.88 | text-primary on it |
| `--background-secondary` | `#FFFFFF` 6.17 | `#1A2120` 9.33 | `#FFFFFF` 9.60 | `#1C2423` 11.48 | text-secondary on it |
| `--background-tertiary` | `#E6EAE9` 4.54 | `#283130` 4.50 | `#DCE2E0` 7.07 | `#323C3B` 7.04 | text-tertiary on it |
| `--background-elevated` | `#FFFFFF` 13.05 | `#232B2A` 12.12 | `#FFFFFF` 16.70 | `#262F2E` 13.05 | text-primary on it |

**Labels and separators**

| Token | Light | Dark | Incr. contrast light | Incr. contrast dark | Ratio measured |
| --- | --- | --- | --- | --- | --- |
| `--text-primary` | `#1D3533` 10.76 | `#E4EDE8` 11.18 | `#0F211F` 12.72 | `#F6FAF8` 10.81 | min on primary/secondary/tertiary bg |
| `--text-secondary` | `#4E6663` 5.08 | `#B8C7C0` 7.61 | `#344946` 7.31 | `#D3DED9` 8.25 | min on primary/secondary/tertiary bg |
| `--text-tertiary` | `#5C6C6B` 4.54 | `#8C9991` 4.50 | `#3B4A49` 7.07 | `#C0CFC6` 7.04 | min on primary/secondary/tertiary bg |
| `--text-disabled` | `#A3B5AE` 2.15 | `#55665F` 2.69 | `#8D9E98` 2.81 | `#6E807A` 3.79 | on secondary bg (no minimum) |
| `--separator` | `#DCE2E0` 1.31 | `#2E3837` 1.35 | `#A3B1AD` 2.22 | `#56635F` 2.52 | on secondary bg (decorative) |
| `--border-primary` | `#74897F` 3.73 | `#6A7F78` 3.84 | `#6B7A73` 4.51 | `#7E8C85` 4.51 | on secondary bg |

**Accent (action only)**

| Token | Light | Dark | Incr. contrast light | Incr. contrast dark | Ratio measured |
| --- | --- | --- | --- | --- | --- |
| `--tint` | `#2B6F7A` 4.73 | `#5FB0B5` 5.32 | `#004F5A` 7.06 | `#87D8E1` 7.01 | min as text on primary/secondary/tertiary bg |
| `--tint-pressed` | `#1F5A63` 7.78 | `#7CC3C7` 9.09 | `#123F46` 11.51 | `#A6DDE0` 14.04 | on-tint on it |
| `--tint-soft` | `#DCEDEE` 7.53 | `#1C3537` 8.53 | `#CDE4E6` 9.05 | `#22403F` 9.02 | tint-ink on it |
| `--tint-ink` | `#1F4F56` 7.53 | `#A9DADD` 8.53 | `#123C42` 9.05 | `#CBEDEF` 9.02 | on tint-soft |
| `--on-tint` | `#FFFFFF` 5.74 | `#0F1715` 7.25 | `#FFFFFF` 9.27 | `#000000` 12.94 | on tint |

**Status** (marks follow a lightness ladder, warning lightest, then success, then danger, so a stacked present / late / absent bar still separates for colour-blind readers)

| Token | Light | Dark | Incr. contrast light | Incr. contrast dark | Ratio measured |
| --- | --- | --- | --- | --- | --- |
| `--state-success-fg` | `#1A6E37` 5.41 | `#7FD69B` 8.11 | `#0D5225` 7.31 | `#A3E8B9` 8.82 | min on own bg, secondary, primary |
| `--state-success-bg` | `#DDF3E3` 5.41 | `#17301F` 8.11 | `#CDEBD6` 7.31 | `#1B3A25` 8.82 | success-fg on it |
| `--state-success-mark` | `#187A3B` 5.40 | `#5FB875` 6.71 | `#03642B` 7.34 | `#6FC884` 7.75 | vs secondary bg |
| `--state-warning-fg` | `#8A5300` 5.61 | `#F2C46B` 8.15 | `#5E3800` 8.40 | `#F8D58F` 8.28 | min on own bg, secondary, primary |
| `--state-warning-bg` | `#FDF0D5` 5.61 | `#3A2E14` 8.15 | `#FBE6BC` 8.40 | `#463616` 8.28 | warning-fg on it |
| `--state-warning-mark` | `#C7860A` 3.07 | `#FED079` 11.32 | `#A16B03` 4.55 | `#FFDC9E` 12.05 | vs secondary bg |
| `--on-state-warning-mark` | `#2A1E05` 5.32 | `#2A1E05` 11.28 | `#FFFFFF` 4.55 | `#1A1203` 14.12 | on warning-mark |
| `--state-danger-fg` | `#8D2A25` 6.90 | `#F1ACA6` 7.66 | `#6E1C18` 8.16 | `#F8C8C3` 8.85 | min on own bg, secondary, primary |
| `--state-danger-bg` | `#FBE3E1` 6.90 | `#3F2220` 7.66 | `#F6D2CE` 8.16 | `#4B2522` 8.85 | danger-fg on it |
| `--state-danger-mark` | `#861213` 9.95 | `#BF544B` 3.58 | `#780108` 11.62 | `#D36D63` 4.63 | vs secondary bg |
| `--on-state-danger-mark` | `#FFFFFF` 9.95 | `#FFFFFF` 4.58 | `#FFFFFF` 11.62 | `#000000` 6.14 | on danger-mark |
| `--state-neutral-mark` | `#798A8B` 3.61 | `#738483` 4.18 | `#5C6D6D` 5.44 | `#8B9C9B` 5.53 | vs secondary bg |
| `--track` | `#ECEFEE` 1.16 | `#2C3534` 1.30 | `#E2E7E5` 1.25 | `#323B39` 1.37 | vs secondary bg (decorative) |

**Area identity** (the tile is the same mid-tone in light and dark, as iOS keeps its Settings icons)

| Token | Light | Dark | Incr. contrast light | Incr. contrast dark | Ratio measured |
| --- | --- | --- | --- | --- | --- |
| `--area-academics-tile` | `#5C39A9` 8.04 | `#5C39A9` 8.04 | `#4F2998` 9.99 | `#4F2998` 9.99 | white glyph on it |
| `--area-academics-mark` | `#5C39A9` 6.60 | `#907AD7` 4.12 | `#4F2998` 7.57 | `#A893F2` 4.96 | min vs secondary bg / own soft |
| `--area-academics-soft` | `#EAE6FE` 8.05 | `#2B2541` 8.00 | `#E2DCFF` 11.00 | `#342E4A` 11.05 | ink on it |
| `--area-academics-ink` | `#4B3681` 8.05 | `#C3BAEC` 8.00 | `#301C5C` 11.00 | `#EEECFF` 11.05 | min on own soft / secondary bg |
| `--area-finance-tile` | `#3F80D8` 3.97 | `#3F80D8` 3.97 | `#2061B6` 6.09 | `#2061B6` 6.09 | white glyph on it |
| `--area-finance-mark` | `#3F80D8` 3.33 | `#AACDFF` 8.78 | `#2061B6` 4.76 | `#CAE0FE` 9.48 | min vs secondary bg / own soft |
| `--area-finance-soft` | `#E0ECFE` 8.02 | `#192B43` 8.01 | `#D2E5FF` 11.08 | `#22334C` 11.01 | ink on it |
| `--area-finance-ink` | `#134485` 8.02 | `#A5C4F0` 8.01 | `#00295E` 11.08 | `#E5EFFF` 11.01 | min on own soft / secondary bg |
| `--area-people-tile` | `#AB4B90` 5.07 | `#AB4B90` 5.07 | `#8E3075` 7.42 | `#8E3075` 7.42 | white glyph on it |
| `--area-people-mark` | `#AB4B90` 4.20 | `#DD8CC3` 6.01 | `#8E3075` 5.63 | `#F5A2D9` 6.85 | min vs secondary bg / own soft |
| `--area-people-soft` | `#FEE2F3` 8.03 | `#3A2032` 8.04 | `#FDD5EF` 11.05 | `#44283B` 11.00 | ink on it |
| `--area-people-ink` | `#70295D` 8.03 | `#E2B2D1` 8.04 | `#4D0D3E` 11.05 | `#FEE5F5` 11.00 | min on own soft / secondary bg |

On a moment card, the secondary line (`--text-secondary`) measures 5.07 to 5.17 on the light softs and 8.15 to 8.35 on the dark ones. Warning text measures at least 5.20. The `--tint` button measures 4.72 to 4.81 against the light softs.

**Charts and levels**

| Token | Light | Dark | Incr. contrast light | Incr. contrast dark | Ratio measured |
| --- | --- | --- | --- | --- | --- |
| `--chart-cat-1` | `#3F80D8` 3.97 | `#AACDFF` 10.05 | `#2061B6` 6.09 | `#CAE0FE` 11.77 | vs secondary bg |
| `--chart-cat-2` | `#5C39A9` 8.04 | `#907AD7` 4.64 | `#4F2998` 9.99 | `#A893F2` 6.12 | vs secondary bg |
| `--chart-cat-3` | `#AB4B90` 5.07 | `#DD8CC3` 6.72 | `#8E3075` 7.42 | `#F5A2D9` 8.34 | vs secondary bg |
| `--chart-cat-4` | `#8D9738` 3.17 | `#CED98B` 10.86 | `#70790E` 4.74 | `#DFEA9A` 12.35 | vs secondary bg |
| `--chart-cat-5` | `#6C411A` 8.72 | `#B28968` 5.20 | `#582F02` 11.52 | `#C29877` 6.07 | vs secondary bg |
| `--chart-cat-6` | `#234D63` 9.08 | `#517488` 3.28 | `#0F3A50` 12.06 | `#7195AA` 4.96 | vs secondary bg |
| `--chart-seq-1` | `#E8E4FF` 1.24 | `#333043` 1.28 | `#DEDAF7` 1.36 | `#3B374B` 1.38 | vs secondary bg |
| `--chart-seq-2` | `#C2B9EC` 1.83 | `#544C72` 2.07 | `#B9AFE2` 2.04 | `#5C547B` 2.27 | vs secondary bg |
| `--chart-seq-3` | `#9E8FD7` 2.85 | `#766AA4` 3.41 | `#9586CD` 3.20 | `#7F73AE` 3.75 | vs secondary bg |
| `--chart-seq-4` | `#7C65C0` 4.69 | `#9B8ADA` 5.49 | `#735CB6` 5.34 | `#A493E4` 5.94 | vs secondary bg |
| `--chart-seq-5` | `#5C39A9` 8.04 | `#C0B0FF` 8.50 | `#552F9F` 9.16 | `#C9BCFF` 9.14 | vs secondary bg (must pass) |
| `--level-1` | `#6C8686` 3.37 | `#728C8C` 3.51 | `#5B7474` 4.00 | `#7E9898` 3.75 | vs track |
| `--level-2` | `#4F6968` 5.11 | `#90ABAA` 5.16 | `#3F5858` 6.11 | `#9CB7B7` 5.42 | vs track |
| `--level-3` | `#344D4D` 7.84 | `#AFCBCA` 7.33 | `#253D3D` 9.26 | `#BBD8D7` 7.65 | vs track |
| `--level-4` | `#1B3332` 11.59 | `#CFEBEB` 10.05 | `#0C2424` 12.98 | `#DCF9F8` 10.41 | vs track |

### Failures and weak points found

**In the current tokens (#713):**

- **No status mark tokens.** `--state-*-fg` are text colours, so the prototypes invented chart and control fills (see below).
- **The status text colours are flat in lightness.** In OKLab, success, warning and danger are L .48 / .49 / .44 in light mode and .81 / .84 / .81 in dark. The success/warning luminance ratio is **1.00** in light. Under protanopia or deuteranopia the minimum ΔE is 0.04–0.06. Words save the chips, but these colours cannot be used as chart marks.
- **`--text-tertiary` is not a tier:** it is 1.16:1 against `--text-secondary` (ΔE 0.03), and 4.53:1 on `--background-tertiary` is borderline.
- **Dark mode:** `--background-tertiary` against `-secondary` is **1.07:1**, so a search field or a pressed row on a cell is invisible.
- **Search field against the page:** `--background-tertiary` on `--background-primary` is **1.07:1** in light. The magnifier glyph and placeholder identify the field, but it vanishes in glare.
- **`info = tint`:** a status chip looks the same as a tinted button. This breaks HIG "don't use the same colour to mean different things".
- **`useV2ChartColors().series`** (tint, crayon blue, violet, gold, orange):
  - series 1 is the action colour;
  - gold and orange reach 2.72 and 2.71:1 on white;
  - under deuteranopia, gold against orange is ΔE **0.02** and blue against violet **0.03**.

**In the round 3 prototype literals:**

| Literal | Where | Ratio | Needs |
| --- | --- | --- | --- |
| Overdue bar `#D9A23A` | on white | 2.29 | 3 |
| Not-due bar `#C9D2CF` | on white | 1.54 | 3 |
| Overdue against not-due | adjacent segments | 1.48 | separable |
| Grade bars `#AEBDB9` | against the track | 1.65 | 3 |
| "Not marked" dashed outline | on white | 1.95 | 3 |
| Last-year bar `#AEBDB9` | on white | 1.95 | 3 |
| Year-strip past months `#AEBDB9` | against the track | 1.65 | 3 |
| Void-reason field border `#C9D2CF` | on white | 1.54 | 3 |
| Today eyebrow `#CFE7E9` | on `#2B6F7A`, 13px semibold | 4.45 | 4.5 |
| Selected "L" segment `#D9A23A` | against the control `#EAEDEC` | 1.94 | 3 |

- Year-strip month labels are 10px, below Apple's 11pt floor.
- The live ring `#7CC5CB` is a teal that is not in the tokens.

**In the crayon palette, used as UI:**

- Orange and gold reach 2.71 and 2.72:1 on white.
- Hue collisions with status: crayon red against the danger fill is ΔE 0.04 (1° of hue); crayon gold against the overdue amber is ΔE 0.05 (6°).
- Crayon teal against `--tint` is ΔE 0.04 (1.20:1).
- The softs collide with status chip backgrounds and the tint:

  | Crayon soft | Collides with | ΔE |
  | --- | --- | --- |
  | teal | `--tint-soft` / success-bg | 0.01 / 0.02 |
  | red | danger-bg | 0.02 |
  | orange | danger-bg | 0.03 |
  | blue | `--tint-soft` | 0.03 |
  | gold | warning-bg | 0.04 |

- Every crayon soft is only 1.20–1.32:1 against white.

**Still weak in my proposal, accepted with a rule:**

- **`--state-warning-mark` (light)** measures 2.65:1 against `--track` and 2.53:1 against `--background-tertiary`. **`--state-danger-mark` (dark)** measures 2.75 and 2.92. Rules:
  - never draw a status mark alone on a track; give it a 2px cell-colour gap;
  - a selected status segment gets a 1.5px stroke in its `-fg` colour (5.22:1 light).
- **`--chart-seq-1…3`** are below 3:1 on purpose (the low end of a ramp). A ramp always comes with a legend and the values (C-9).
- **Area softs** sit 1.12–1.22:1 against the cell. Finance soft is ΔE 0.02 from `--tint-soft`, and People soft is 0.03 from danger-bg. Rule: softs appear only as the moment-card surface, never as chips, so they never carry meaning alone. Pastels this light cannot carry identity; the tile and the mark do.
- **Increased-contrast light `--on-state-warning-mark`** reaches 4.55:1 (AA, not 7): no text colour reaches 7:1 on a mid-tone amber.
- **Greyscale:** the Finance and People marks differ by only 1.28:1 in luminance, so charts need direct labels (already rule C-7).

---

## 4. Chart palette

**Categorical, 6 series:** `#3F80D8` blue, `#5C39A9` violet, `#AB4B90` plum, `#8D9738` olive, `#6C411A` brown, `#234D63` petrol.

- Dark: `#AACDFF`, `#907AD7`, `#DD8CC3`, `#CED98B`, `#B28968`, `#517488`.
- Every series passes 3:1 against the cell in both themes (lowest: light 3.17, dark 3.28).
- **Colour-blind check:** the minimum pairwise ΔE across normal vision, protanopia and deuteranopia is **0.10** in light and **0.10** in dark (tritanopia 0.08).
- Olive and brown supply the yellow axis that colour-blind readers rely on. Olive is ΔE 0.09 from the warning mark, and brown is 0.08 from the warning text colour and 0.10 from the danger mark. So series 4–6 appear only in charts with 4+ series, and never on a card that also shows status.
- The series order is fixed. Single-series charts use the area mark instead.

**Sequential, 5 steps (Academics violet; low to high):**

- Light: `#E8E4FF` `#C2B9EC` `#9E8FD7` `#7C65C0` `#5C39A9` (OKLab L .93 → .45).
- Dark (reversed, dark to light): `#333043` `#544C72` `#766AA4` `#9B8ADA` `#C0B0FF`.
- Adjacent steps differ by ΔL 0.12 (CVD ΔE ≥ 0.12).
- For Finance or People, use the same L and C steps in their hue.
- Use it for ordered data: grades, days late, heatmaps.

**Status set for charts:**

| Mark | Light | Dark |
| --- | --- | --- |
| success | `#187A3B` | `#5FB875` |
| warning | `#C7860A` | `#FED079` |
| danger | `#861213` | `#BF544B` |
| neutral | `#798A8B` | `#738483` |

- Lightness ladder: warning .67, success .51, danger .40.
- **Colour-blind check:** minimum ΔE **0.10** in light and **0.12** in dark across normal, protan and deutan. Luminance ratios are 1.76 (warning/success), 1.84 (success/danger) and 3.24 (warning/danger). Today's fg colours give 1.00, 1.34 and 1.33.
- To get there, danger is a deep crimson, not the brighter `#B3443E`. That is deliberate: absent is the one thing on a roster that must stand out.

**Marks:**

- **Progress ring:** the task's area mark on `--track`, 7px on cards and 5px in tiles, round caps. In the centre: the number (cards) or nothing (tiles). When complete: a check glyph, same colour. Never two same-colour rings in one row for different measures: the Schools hub gets an Academics ring and a Finance ring.
- **SABER level bars:**
  - four segments with 4px gaps; filled segments all take `--level-N` for the level reached;
  - unfilled segments are `--track`;
  - the word is in `--text-primary`; the change arrow is in success-fg or warning-fg;
  - adjacent levels differ by ΔL 0.10, and every level passes 3:1 against the track (lowest 3.37).
- **Sparklines:**
  - one series, 2px, in the area mark, no axes;
  - today's point is a 4px dot with a 2px cell-colour halo;
  - the "usually" level is a 1px `--track`-coloured line, not a second hue;
  - under Data Saver, the sentence replaces it (C-11).
- **Stacked bars** (owed, present / late / absent): status marks with 2px cell-colour gaps, and a label under each segment.
- **Replace** `useV2ChartColors().series` with `--chart-cat-1…6`. Add `seq`, `status` and `level` arrays, and stop reading `--crayon-*`.

---

## 5. Culture: red in Nepal

**Red's two meanings in Nepal:**

- It is festive and sacred: tika at Dashain, sindoor and red wedding dress, Durga, the crimson of the flag and the rhododendron.
- It is also the warning colour on road signs, on Android and banking apps, and in the red pen teachers use for corrections.

The festive meaning belongs to large, saturated, ceremonial surfaces. The warning meaning belongs to small marks next to words. Users already read red that way on their phones.

**Recommendation: keep danger red, but make it rare and always explained.**

1. Use red only for absent, 60+ days late, failed or rejected, and a destructive action the person did not choose (§2 severity table). On the round 3 screens, red then drops from 7 of 24 screens (Families, Guardians, FinanceOverview, Invoices, SchoolHealth, AttendanceFix, AcademicsEdit) to 2 (AttendanceFix, FinanceOverview).
2. Always pair red with a word or a glyph ("absent", "60+ days", ✕). Never use red alone as a number colour without its label.
3. Never use red decoratively. No red area hue (which also removes the crayon "Platform red"), no red festival themes, no red for levels (SABER Latent) or for missing data.
4. Festival greetings (Dashain, Tihar) get illustration, not UI colour.
5. Trends: don't colour up as green and down as red by default. Colour a direction only when it has a clear good or bad meaning (attendance up is good, "students left" up is not); otherwise use neutral with ▲ / ▼. Money going out (refunds, voids) is neutral with a minus sign, never red.
6. Verify with pilot principals: show the absent segment and a 60+ days count, and ask what each means. Also check that the Nepali share-price apps they use show gains in green; I believe they do, but have not confirmed it.

---

## 6. Per-screen changes (round 3)

"Neutral avatars" means `--background-tertiary` with `--text-secondary` initials in place of `--tint-soft`.

**Main.png**
- Replace the dark gradient card with the Academics moment card:
  - surface `--area-academics-soft`, headline in `--area-academics-ink`;
  - ring in `--area-academics-mark` on a white track, Academics tile beside "Now · attendance";
  - filled `--tint` "See the 3 classes".
  - This also fixes the 4.45:1 eyebrow.
- Also now: a solid Academics tile (pencil) and a People tile replace the grey tile and the faces-as-icon. The marks bar uses `--area-academics-mark`, not tint.
- Fees tile:
  - ring in `--area-finance-mark` with a Finance tile;
  - owed bar in `--state-neutral-mark` + `--state-warning-mark` with a 2px gap (today 1.54 and 2.29:1);
  - the Students sparkline uses `--area-academics-mark`.
- The tab bar says Money here and Finance on OneSchool, AcademicsOverview-YearEnd and the Students screens. Pick one.

**Main-AttendanceDone.png**
- Same card treatment.
  - The sparkline uses `--area-academics-mark`, with today's dot haloed.
  - "Usually 91%" becomes a thin `--track` line, not a second colour.
- The card and the Students tile both chart 30-day attendance. Give the tile another fact (joined and left this term) or drop its sparkline.
- Close the empty gap between the sentence and the sparkline.

**Main-MarksDue.png**
- The card's moment ("Term 2 marks: 62% entered") repeats as the first Also now row. Drop a moment from Also now while it is the card.
- Card: Academics surface, with the progress bar in `--area-academics-mark` on a white track.
- About 200px of empty page sits above the tab bar. Fill it with Your people or This week ("no empty slabs").

**Main-LongName.png**
- No change beyond Main.png. The balanced three-line title stays `--text-primary`, never tinted.

**Main-ShortName.png**
- No change beyond Main.png.

**SchoolsHub.png**
- Each row has two identical teal rings that mean different things. Make the attendance ring and sparkline `--area-academics-mark` and the fees ring `--area-finance-mark`.
- Grow the 16px micro-rings to 20px with a 3px stroke: they disappear in sunlight.
- "4 OF 5 MARKED · 92% PRESENT" is a summary, not a section label. Set it in sentence case, in `--text-secondary` (and Devanagari has no capitals).
- Amber stays only for Lakeview's past-deadline badge and line, and for the "falls due this week" fact.

**AcademicsOverview.png**
- Year strip:
  - current month `--area-academics-mark`, past months `--state-neutral-mark` (today 1.65:1), future `--track`;
  - month labels at least 11px (today 10px).
- Grade bars:
  - all in `--area-academics-mark`; today the grey bars measure 1.65:1;
  - mark the lowest grade with a bold label and the sentence, not a teal bar: teal says "tappable or selected", and here it puts the brand colour on the worst grade.
- Grade 5 "Not marked" before the deadline is a state, not a warning:
  - an empty track with a `--state-neutral-mark` dashed outline (today 1.95:1);
  - "Not marked" on one line in `--text-secondary`.

**AcademicsOverview-Exams.png**
- One `--area-academics-mark` for every bar. Grade 6 is already named by the amber sentence under the chart, so don't also tint its bar.
- "Done" for Grade 1–3 becomes `--state-success-fg` with a check glyph.
- Year strip as on AcademicsOverview.png.

**AcademicsOverview-NewSession.png**
- The roll-number progress bar becomes `--area-academics-mark`, not tint.
- Year strip as on AcademicsOverview.png. Nothing else.

**AcademicsOverview-YearEnd.png**
- The current step ("2 Publish results") wears an amber badge, so it reads as late. Use a solid `--area-academics-tile` badge for the current step, neutral for later steps and a success check for done.
- Year strip as on AcademicsOverview.png. The tab label is Finance here and Money on Today.

**AcademicsEdit.png**
- The red minus on "Attendance today" only unpins a card: it can be undone and nothing is lost. Use a neutral minus; red means delete.
- Three tinted "Pin" capsules colour the backgrounds of several controls (HIG). Plain `--tint` text buttons are calmer.
- The switch, the plus buttons, Cancel and Done in tint are correct.

**SchoolHealth.png**
- Level words go to `--text-primary` semibold. Today "Latent" is red, which turns a maturity level into an error, and "Established" is in `--tint-ink`, which reads as a link.
- Bars: the whole bar takes `--level-N` for the level reached, instead of teal segments on every row.
- The only colour on the screen is change: ▲ `--state-success-fg` or ▼ `--state-warning-fg` beside a level that moved this term (§11.17 rule 4).
- Put an area tile at the start of each row (Learning and attendance → Academics, Teachers → People, Finance → Finance) and order rows weakest first, so hierarchy does what colour used to.

**LiveAttendance.png**
- Replace the off-token ring `#7CC5CB` with the dark `--area-academics-mark` (`#907AD7`) on the dark `--track`.
- Name the surface `--background-inverse` (it is `#1D3533`, the text colour used as a background) so dark mode can map it.
- The white button and the teacher faces are correct.

**VoidReceipt.png**
- Change the reason field border from `#C9D2CF` (1.54:1) to `--border-primary` (3.73:1).
- Keep "Void Receipt" in tint, not red (G-10). Nothing else.

**OneSchool.png**
- The "You" marker is a tint dot with a ring: it looks like a slider thumb. Use a `--text-primary` tick with the "You 91%" label and a `--state-neutral-mark` range band.
- Bars:
  - this year: attendance `--area-academics-mark`, fees `--area-finance-mark`;
  - last year: `--state-neutral-mark` (today `#AEBDB9`, 1.95:1).
- The set-up ring is not data about the school: use neutral (`--text-secondary` on the track) with a grey Settings tile.
- The green ▲ deltas are right.

**Organization.png**
- The "Setting up" chip uses `--tint-soft` / `--tint-ink`, the same capsule as a tappable "Pin". Make it a neutral chip with a clock glyph.
- This is a Settings page: the school tiles stay neutral, with no area colour. Nothing else.

**StudentsRoot.png**
- Neutral avatars. Today the BT avatar is `--tint-soft` while the others are grey, so it looks selected.
- The Families and Enrollments rows keep their neutral glyph tiles: inside Academics, an Academics tile adds nothing.
- Amber "3 waiting" (pending) and the neutral "Left" chip are correct.

**Families.png**
- The overlapping avatars clip their initials ("A RS", "B' ST"). Limit overlap to 30% and add a 2px `--background-secondary` ring. Use neutral fills.
- "Students with no guardian 20" in red → `--state-warning-fg`, the same as "no phone 38". Missing data needs attention; it is not danger.
- The 74% reach bar becomes `--area-academics-mark`, not tint.

**Guardians.png**
- "1 invoice 12 days late" in red → `--state-warning-fg`. Under 60 days, late is amber everywhere, as on Today and Finance.
- Neutral avatars (BT, MT).
- One filled button ("Take payment") and one tinted button ("Add phone") is the right split.

**Enrollments.png**
- Neutral avatar for AK, in the list and in the sheet.
- The sheet is right: the tinted Classroom value with its chevron, the filled tint "Admit to 5 A" and the neutral "Not joining".

**FinanceOverview.png**
- The ring becomes `--area-finance-mark`, not tint.
- Owed bar: `--state-neutral-mark` (not due) and `--state-warning-mark` (late) with a 2px gap. Today they measure 1.54 and 2.29:1, and 1.48:1 against each other.
- "Families more than 60 days late 41" stays `--state-danger-fg`: the one red on the screen, by the severity rule.
- Neutral avatar for PK.

**Invoices.png**
- "12 / 26 / 31 days late" in red → `--state-warning-fg`. Red starts at the 60-day bucket that the Finance overview counts.
- Neutral avatar for CB. The menu-title tint ("Due in Mangsir 2083 ▾") is correct.

**Payments.png**
- Neutral avatars for PK and KR.
- Everything else is right: amounts in `--text-primary`, Voided as a neutral chip with a strike-through, and no green for money coming in.

**AttendanceFix.png**
- A and L fills:
  - A: `--state-danger-mark` with white text (9.95:1);
  - L: `--state-warning-mark` with `#2A1E05` text (5.32:1);
  - the selected status segment gets a 1.5px `-fg` stroke, because the L fill alone is 2.53:1 against the control (today 1.94:1).
- Give the absence dot on the avatar a 2px `--background-secondary` ring, so it shows on any photo.
- Neutral avatars (BR, EP). The P / A / L letters, the coloured "absent" and "late" meta lines and the save-bar counts are correct.

---

## 7. Risks and what to test

**Sunlight and glare.** A simple glare model adds reflected light k (as a fraction of white) to both colours:

| Pair | No glare | k = 0.10 (bright office) | k = 0.30 (outdoors, low-end LCD) |
| --- | --- | --- | --- |
| `--text-primary` on white | 13.05 | 6.37 | 3.55 |
| `--text-secondary` on white | 6.17 | 4.26 | 2.87 |
| `--tint` text on page | 5.20 | 3.71 | 2.59 |
| Finance mark on white | 3.97 | 3.15 | 2.39 |
| Pastel card edge | 1.22 | 1.19 | 1.16 |

- What it means: outdoors, only primary-weight text and saturated marks survive. Every key number must be `--text-primary` and semibold, never secondary or tint. Identity has to live in tiles and marks, because the pastels disappear.
- **Test:** three phones (a low-end IPS-LCD Android, a mid-range AMOLED, an iPhone), outdoors at midday at 50% and 100% brightness. Tasks:
  - find the overdue amount;
  - tell absent from late on the roster;
  - say which Today tile is Finance;
  - read School health's weakest area.

**Low-end Android.**
- Most such screens show only sRGB and many are 6-bit. Pastels ΔE 0.02–0.04 apart can band or clip to white.
- Test every screen with the softs forced to white: nothing may lose meaning.
- AMOLED oversaturation makes violet and plum loud. Check the tiles at full brightness.
- Declare `color-scheme: light dark` so Chrome or Samsung Internet "force dark" does not invert the pages (test Samsung Internet's dark mode).
- Ship the in-app "Increase contrast" switch, since the Android setting may not reach `prefers-contrast`.

**Dark mode.**
- Area softs sit 1.12–1.14:1 against the cell, enough for a card.
- Tiles keep the light mid-tone; the glyph stays white (3.97:1 lowest, Finance).
- `--state-danger-mark` is 2.75:1 against the dark track and 2.92:1 against the control. The stroke rule covers it; verify it on the roster.
- Light Devanagari on dark halates at 13px: use weight 500 for secondary Nepali text.
- Check the increased-contrast dark mode on an AMOLED phone at night.

**Nepali (Devanagari).**
- Matras, the head line and conjuncts lose legibility before Latin does.
- Rules:
  - no Devanagari below 14px in `--text-tertiary`;
  - coloured Devanagari (warning or danger lines) at 15px or larger;
  - section headers can't rely on capitals: use weight and `--text-secondary`.
- Test StatusBadge widths with the Nepali words for absent, late and paid, and test digits through `localDigits` inside rings.
- Check that colour-only status never stands in for a missing translation.

**Colour blindness.**
- Red–green colour blindness affects a few percent of men. For them all three area hues fall towards blue (minimum ΔE 0.10, with lightness doing the work). So:
  - area identity must always also come from the glyph and the label;
  - categorical charts need direct labels.
- Ask two or three colour-blind staff to run the sunlight tasks.

**Process and regression.**
- `contrast.test.ts` covers 17 text pairs. Extend it to:
  - marks against the cell and the track;
  - the area tile, soft and ink pairs;
  - the increased-contrast modes.
- Port `check.py`'s colour-blind check so that a pair under ΔE 0.08 fails CI.
- Run the HIG lint (`pnpm check:hig`) against the amended P2, so area colour can enter only through `AreaTile` and the chart hook.

---

## Appendix: scripts (in the scratchpad folder)

- `colorlib.py`: WCAG contrast, OKLab and OKLCH conversion, Machado colour-blindness simulation.
- `audit_current.py`: current tokens, prototype literals and the crayon palette.
- `design.py`: proposed tokens, written to `tokens.json`.
- `check.py`: contrast, lightness ladders, colour-blind separation and collisions; output in `check_out.txt`.
- `eval_cat.py`, `search_cat.py`, `opt_status.py`: categorical palette search and status ladder optimisation.
- `sunlight.py`: the glare model.
- `table.py`: generated the token tables.
- `mock.py`: renders `render/mock.svg.png` and `render/mock_deutan.svg.png`, a visual check of the proposal in four modes and as seen with deuteranopia.
