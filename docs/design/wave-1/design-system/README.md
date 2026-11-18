EdForge runs the school day for office staff, teachers, parents and students, starting with PABSON private schools in Nepal. The product already has the right structures: the StatBand, the invoice and receipt pages, the two-column payment and invoice forms, the sidebar. This system keeps every one of them as production renders it and changes the colour: a box of crayons on daylight paper in light, and a calm dusk in dark. The aim is a product that feels colourful, light and easy without anyone having to relearn a screen.

## The rule: keep the structure, change the colour

- **Keep:** layout, geometry, type scale, spacing, component anatomy and copy. Radii stay 8px for controls, 12px for StatBand and alerts, 16px for cards and the content pane, 24px for the active sidebar pill. Type stays Inter.
- **Change:** colour values, colour at rest, and dark mode.
- **Same token names as production.** Every name in `packages/theme/src/base.css` (`background-*`, `text-*`, `border-*`, `action-*`, `state-*`, `accent-*`, `file-*`, `mint*`) and the shell's `--shell-*` keep their meaning; only values change. Production stores them as `R G B` triplets for `rgb(var(--x) / alpha)`, so convert each hex here when applying it. Wherever production uses a token at an alpha (cards at `border-primary`/60%, StatBand at 35%, dividers at 15%), keep that alpha.
- **New, additive families:** `crayon-*` (the palette), `area-*` (one crayon per product area), `sky-*` (time-of-day bands).

## Colour

- **Brand teal** `action-primary-bg` #2b6f7a, from the sign-in page, is the only primary-action colour (it replaces green #0f6e56). White text on it is 5.7:1 in both themes.
- **Daylight (light).**
  - The shell frame (`shell-page-bg`) is mint #e6f0e0 instead of lavender, as set on this page. Inside the white content pane, `background-primary` (paper panels, table stripes, search fields) is the lighter sign-in canvas #f3faef instead of warm off-white.
  - The content pane and cards are white. `background-tertiary` #ecf5ec is the inset, hover and selected surface.
  - Ink is deep green-teal: `text-primary` #1d3533, `text-secondary` #4e6663, `text-tertiary` #5b6f6c, all AA on every surface including the deeper canvas.
  - The control edge (`border-primary` #74897f) and focus ring (`border-focus` #418f95) clear 3:1 on the canvas.
- **Dusk (dark).**
  - Surfaces are built from the brand's green-teal ink, not navy-black: canvas #141d1b, cards #1a2522, tertiary #22302c.
  - Text is a soft off-white (#e4ede8) instead of pure white.
  - State inks are soft tints instead of neon: sea-glass #a6d8d0 for success (was #6ee7b7), butter #ecca82 for warning (was #fdd04d), rose #f1aca6, periwinkle #b4c3f4.
  - Hairlines are real colours (#2c3b37) instead of white at low alpha, and the control edge is a quiet #6a7f78 (3.5:1+).
  - Shadows are deeper, not glowing.
- **The crayon box.** Six hues, each a soft / crayon / ink set in both themes. The crayon colour fills and marks; the ink carries text and icons. In light, orange and gold crayons are fill-only (2.7:1 on white).

  | Hue | Light soft · crayon · ink | From the sign-in page |
  | --- | --- | --- |
  | teal | #d9ece6 · #2f7d84 · #214946 | logo stem |
  | orange | #f5dcca · #e5844d · #804224 | logo middle bar |
  | violet | #e8ddfc · #754fc5 · #482e82 | logo base bar |
  | gold | #fbeab0 · #ce9133 · #745420 | blocks, books |
  | blue | #dbe5fd · #486ad9 · #243976 | alphabet block, plane |
  | red | #f9d9d8 · #c2514c · #702623 | schoolhouse roof |

- **Colour at rest, not only for alarms.** Today most chips and icon tiles are grey, so colour only appears when something is wrong. Now every StatBand icon chip, empty-state tile and active nav pill takes a crayon that matches its meaning. Top ticks and coloured values stay reserved for attention states.
- **Areas.**
  - Home and Analytics: teal. People: orange. Academics: violet. Finance: gold. Messages: blue. Ed-Fi / platform: red. Settings: neutral ink.
  - The old module accents (`accent-academics` …) now point at these crayons, and attendance becomes blue.
  - The sidebar's nine `--a-*` hues collapse onto the same box: emerald and teal become teal, violet and indigo violet, amber gold, sky and blue blue, rose red, slate ink.
- **States.**
  - Success is teal soft with teal ink (Paid, Present), so success and danger never depend on green-versus-red.
  - Warning is gold (Partially paid, Amount due), danger is red (Overdue), info is blue (Issued), neutral is ink on tertiary (Draft, Written off).

## Type

- **Inter** for all operator UI, at production sizes: page heading 24/30px, section 18px, body 14px, StatBand label 11px uppercase semibold and value 30px semibold with tabular figures.
- **Fraunces** stays for portal display moments (hero greetings, StatStrip values).
- **Outfit and Caveat** are brand-moment faces from the sign-in page: the wordmark, hero taglines, the hand-written greeting. They are not used inside operator pages.
- Noto Sans Devanagari for Nepali.

## Components

- **StatBand** keeps its anatomy exactly. Changes:
  - each segment takes a `hue`, so its icon chip is coloured at rest;
  - the value never wraps, and the "NPR" prefix is set at 0.55em in `text-secondary`.
- **Sidebar** keeps the 24px pill. Changes:
  - the active fill is the area's soft colour, and the label and icon use the area's ink;
  - in production the label is 92% accent, about 2.5:1, which fails AA.
- **Buttons, cards, badges, tabs, inputs, alerts, empty states** keep production geometry and take the new values. Small fixes:
  - FilterTabs' active text uses `action-primary-fg`; production's `text-inverted` fails in dark at 2.3:1.
  - The Switch's off track uses `border-primary` so it is visible on white.
  - Empty states name the cause ("No invoices match these filters").

## Content fundamentals

- Keep the production voice. It is already good: "Money received at the school office: cash, bank transfer or cheque.", "Nothing is charged twice.", "Who is paying?".
- **Never mix money formats on one screen.** Today the same screen shows "NPR 77.2L", "NPR 6.2 lakh" and "NPR 19,354".
- **Show both calendars as production does:** BS beneath AD in `caption`.
- No emoji in product UI except the home greeting's wave.

## Focus, motion, icons

- **Focus:** a 2px `border-focus` ring with a 2px `background-primary` offset, 3:1 or better in both themes.
- **Motion:** unchanged (150 / 220 / 320ms, standard easing, reduced motion respected). Signature icon motion stays.
- **Icons:** lucide at 2px stroke, coloured by the ink of their context.

## Logo

- Use `edforge-logo.svg` (gradient) on light grounds and `edforge-logo-white.svg` on dark or teal grounds. `edforge-favicon.svg` is the app icon.
- On the sign-in card the strokes are drawn as crayons: stem teal, middle orange, base violet.
- Write the name "EdForge": capital E, capital F, one word.

## Not covered yet

- **Cards still to add:** DataTable, Modal, Drawer, Select, Combobox, RadioGroup, Textarea, PageHeader, PageShell, SectionCard, the invoice-detail line-item panel, the Record payment and Generate invoice layouts, the billing-health donut and ageing bar, Dropdown, Avatar, BsDatePicker, and the attendance charts.
- **Cream panels:** the line-item panels on invoice and receipt detail use a cream "paper" fill today. Moving them onto `background-secondary` white with a `border-secondary` rule is proposed but not shown yet.
