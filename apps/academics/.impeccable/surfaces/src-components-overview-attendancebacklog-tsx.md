---
version: 1
slug: "src-components-overview-attendancebacklog-tsx"
primary_target: "src/components/overview/AttendanceBacklog.tsx"
related_targets: []
---

# Surface brief: principal/VP attendance backlog

## Scope

A design-only refinement of `apps/academics/src/components/overview/AttendanceBacklog.tsx` on `/academics`, with a static prototype at `docs/design/prototypes/principal-classroom-backlog/index.html` and two views: By classroom and By date. No application code or production data changes.

## Mode

Operate.

## Audience and job

A principal or vice principal reviewing attendance across the whole school needs to know which classrooms repeatedly owe attendance, which day to open first, and whether the backlog is getting better. A full-time teacher is out of this surface's scope: their assigned-class workload belongs to Today and their classroom list.

## Proof and constraints

Synthetic pilot-scale data: 14 unique classrooms and 67 unmarked classroom-day instances over five school days. Daily totals are 14 + 14 + 14 + 13 + 12 = 67. All names are invented. The model must work at desktop, tablet, and phone widths, in light/dark, English/Nepali, keyboard/touch, and without sideways scrolling. Existing EdForge tokens, band/list grammar, 44px phone targets, plain language, and read-only behavior are binding.

## Direction contract

### THESIS

Turn a repetitive date backlog into an actionable classroom register: each classroom appears once with its five-day missing pattern and a next action. By date remains available as a secondary operational view.

### OWN-WORLD

EdForge's warm neutral grouped surfaces, semantic tint/status colors, Inter, tabular figures, hairline-separated groups, full borders, and compact decision bands. No new palette, glass treatment, gradient text, nested cards, sparklines, or decorative motion.

### STORY

The principal sees 67 classroom-days, understands that these are not 67 classrooms, scans grade groups and repeated non-completion, then opens the latest unmarked day for one classroom. Switching to By date answers the different question “who was not marked on this day?”

### FIRST VIEWPORT

Title and honest unit definition, By classroom / By date toggle, Monthly report, search/grade filters, then grade-grouped classroom rows. Each row carries classroom, teacher, five daily states, missing count, and latest-missing-day action. Phone uses grouped rows rather than tables and keeps a full-width latest-missing-day action.

### FORM

seed: none (pinned)

“One school day, one truth, one calm interface” and the owner-approved pilot refinement: “Teacher: assigned-class workload; Principal/VP: grade-grouped school-wide views with backlog grouped by classroom by default, plus an optional by-date view.”

### FINISH

"unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
