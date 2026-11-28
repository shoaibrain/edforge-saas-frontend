# Wave 4 design handoff

Wave 4 has two handoffs: People, and Academics exams and course details.

## People

Wave 4 redesigns the People module (staff) in the language of the newest Finance and Academics screens. The design lives in two claude.ai artifacts, where the owner reviews it with comments. These are private until shared from each page's Share menu.

| What | Where |
| --- | --- |
| Interactive canvas: Overview, Staff + quick look, Profile (6 tabs), Add staff, Leave, Lifecycle moments, Phone | EdForge People redesign: https://claude.ai/artifact/6AQrMYH74Nt3E5sMH7N7DQ |
| Design system: tokens (from `packages/theme/src/base.css`, Daylight + Dusk), brand book, People rules, 19 component cards | EdForge Design System: https://claude.ai/artifact/CyF3vteaqLHUsYEMTxqVPL |
| Implementation plan | [specs/people-implementation-plan.md](specs/people-implementation-plan.md) |

In the canvas, press Play to click through: rows open the quick look, flags and chips filter, tabs switch, and leave requests can be approved. Tweaks › Dusk shows the dark theme. The figures, staff and dates are made up for the Scoggins test tenant (Friday, 12 Mangsir 2083). A dashed "needs backend" marks anything the server can't back yet.

## Academics: exams and course details

Wave 4 covers the Academics pages the earlier waves left: the exams list, creating and editing an exam, the exam lifecycle (subjects, marks, result cards), course details and the Academics overview. The approved canvas sources are kept here, frozen at approval. The plan is in [specs/](specs/).

Production is the source of truth for behaviour, and the Ed-Fi model and the backend contracts are the source of truth for data. Where a board and the shipped page differ, the PR says why.

### How to view

The live canvas, with clickable prototypes and Tweaks switches for role, archetype, status and grading, is the Design artifact "EdForge Academics · Exams and Course detail" at https://claude.ai/artifact/FDk1tgR1GoSyD5fffJrp1C. It is private to the owner until it is shared from its Share menu.

The `.dc.html` files in [academics-exams/](academics-exams/) are that canvas's own sources. They need the canvas runtime to render, but read as plain HTML. Each file's `<script>` block holds the data, the states and the rules each board demonstrates. [canvas.json](academics-exams/canvas.json) lists the boards and carries the review notes: production findings, backend asks B1–B21, the table system and the design principles.

| Board | Route | Plan |
| --- | --- | --- |
| [Main](academics-exams/Main.dc.html) | `/academics/exams` | [specs/academics-exams-implementation-plan.md](specs/academics-exams-implementation-plan.md) |
| [ExamForm](academics-exams/ExamForm.dc.html) / [ExamEdit](academics-exams/ExamEdit.dc.html) | `/academics/exams/new`, `/academics/exams/:examId/edit` | same |
| [ExamDetail](academics-exams/ExamDetail.dc.html) | `/academics/exams/:examId` | same |
| [CourseDetail](academics-exams/CourseDetail.dc.html) | `/academics/curriculum/:courseId` | same |
| [Overview](academics-exams/Overview.dc.html) | `/academics` | same |

The students, staff and figures on the boards are made up for the Scoggins test tenant. The production walk-through behind the findings was read-only, with every write blocked in the browser. Test-tenant data was treated as evidence to check against the code, not as the spec.

### Design system

- The colours, type and components come from the EdForge design system (crayon palette, Inter): [academics-exams/ds/](academics-exams/ds/).
- Tables use the Finance page-kit (`PulseBand`, `Flag`, `SearchPill`, `PillSelect`, `QuickLookPanel`, `SelectionContextBar`), so Exams look and behave like Invoices, Payments and Student accounts.
- Headers follow two principles. Apple: one status sentence, one primary action, consequential steps in a sheet. Google for Education: banner, plain tab names, a To-do feed.
