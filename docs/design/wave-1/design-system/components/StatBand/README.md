# StatBand

The KPI strip at the top of Finance overview, Invoices, Payments, the invoice and receipt detail pages and Record payment: one bordered band of metric segments.

Production structure from `packages/ui/src/components/StatBand.tsx`, unchanged; only colour comes from the new tokens.

## Anatomy (kept exactly)
- One band: 12px radius, border-primary at 35%, background-secondary. Segments are separated by border-primary at 15%.
- Segment: 16px × 20px padding. A 28px icon chip (8px radius) beside an 11px uppercase semibold label in text-tertiary.
- Value: 30px semibold, leading-none, tabular figures (36px for the `primary` segment), then at most one micro-viz: delta chip, StatusPill, meter or donut.
- Sub line: 12px text-tertiary; a hover `detail` line may replace it.
- `state` adds a 2px top tick and tints the chip: good (success), warn, critical, info. warn and critical also colour the value.

## What changes
- **Colour at rest.** Today a "normal" segment's chip is grey, so the band only shows colour when something is wrong. Each segment now takes a `hue` from the crayon box that matches its meaning (totals in the area's colour, collected in teal, outstanding in blue, accounts in orange). The top tick still appears only for attention states.
- **One layout fix.** The value never wraps (white-space: nowrap), and the currency prefix is set at 0.55em in text-secondary. Production broke "NPR / 29.5L" over two lines on the finance overview.

## Consumer provides
- `metrics[]`: `label`, `value` (with currency split out), `icon`, `hue` (new: teal · orange · violet · gold · blue · red), `state`, `emphasizeValue`, `primary`, `sub`, `detail`, one of `delta` / `pill` / `meter` / `donut`, `onClick` + `active` for filter segments.
