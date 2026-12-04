# EdForge mobile prototypes (revision 2)

> **Newer round:** the phone shell approved on 4 Dec 2026 (glass dock, lean headers, Today per role, one list data view) is in [`phone-shell/`](phone-shell/README.md), with its spec in [`../edforge-phone-experience.md`](../edforge-phone-experience.md) (epic #756). Where they conflict with the boards below, the newer round wins.

Static exports of the phone prototypes behind [`../edforge-apple-hig-system.md`](../edforge-apple-hig-system.md) §10.

- `screens/`: PNG renders at 2×.
  - Row 1 boards are 390 × 844.
  - Round 2 (`CashierToday`, `PrincipalToday`, `AttendanceNe`, `Offline`, `Receipt`) is 360 × 740.
  - Round 3 homes (`HomePrincipal`, `HomeAdmin`, `HomeAccountant`) are 390 × 844.
- `src/`: the artboard sources (`.dc.html`) and the canvas index (`canvas.json`). They are design-canvas files and need the canvas runtime to be interactive. Read them as annotated markup.

All names, numbers and schools in them are made up. They are design references, not production code: build the real screens from the `packages/ui` primitives (spec §3, §10.5).

| Screen | File |
| --- | --- |
| Teacher Today | `screens/Main.png` |
| Account sheet (school switcher, EN/ने, dark mode, settings) | `screens/AccountSheet.png` |
| Take attendance | `screens/Attendance.png` |
| Fee counter | `screens/Counter.png` |
| Exam mark entry | `screens/Marks.png` |
| Leave decision (reference until shoaibrain/edforge#1601) | `screens/Leave.png` |
| Cashier counter home (alternative) | `screens/CashierToday.png` |
| Principal Today, round 2 (superseded by HomePrincipal) | `screens/PrincipalToday.png` |
| Attendance in Nepali | `screens/AttendanceNe.png` |
| Save with no connection | `screens/Offline.png` |
| Payment recorded | `screens/Receipt.png` |
| Principal home | `screens/HomePrincipal.png` |
| Organization admin home | `screens/HomeAdmin.png` |
| Accountant home | `screens/HomeAccountant.png` |
