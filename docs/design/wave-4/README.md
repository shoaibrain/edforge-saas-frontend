# Wave 4 design handoff: Academics exams and course details

Wave 4 covers the Academics pages the earlier waves left: the exams list, creating and editing an exam, the exam lifecycle (subjects, marks, result cards), course details and the Academics overview. The approved canvas sources are kept here, frozen at approval. The plan is in [specs/](specs/).

Production is the source of truth for behaviour, and the Ed-Fi model and the backend contracts are the source of truth for data. Where a board and the shipped page differ, the PR says why.

## How to view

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

## Design system

- The colours, type and components come from the EdForge design system (crayon palette, Inter): [academics-exams/ds/](academics-exams/ds/).
- Tables use the Finance page-kit (`PulseBand`, `Flag`, `SearchPill`, `PillSelect`, `QuickLookPanel`, `SelectionContextBar`), so Exams look and behave like Invoices, Payments and Student accounts.
- Headers follow two principles. Apple: one status sentence, one primary action, consequential steps in a sheet. Google for Education: banner, plain tab names, a To-do feed.
