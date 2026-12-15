# Live wave suite (test tenant only)

Real browser and API runs as the agent personas on the test tenant `dev-pabson-primary`
(school QASARAS). Never the pilot: `live.ts` checks the stored session's tenant id against the
pinned hash from `scripts/test-personas` and refuses any other tenant or host.

```bash
node scripts/test-personas/login.mjs all --origin https://edforge.app   # needs EDFORGE_TEST_PERSONAS; tokens last about 1 h
PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium pnpm test:e2e:live    # add a file path or -g "<flow>" to narrow
LIVE_BASE_URL=https://<preview>.vercel.app ...                           # run against a preview (log in with --origin <preview> too)
```

| Spec | Waves | Flows |
|---|---|---|
| `roles-landing` | R1 | every persona lands on its own sidebar; wrong-role pages show Access Denied and the API refuses |
| `attendance-exams` | R2, FE batch 1 | teacher day view, attendance save and upsert read back through the API, wrong-role write refused, exams list, exam setup form and discard, timetable toggles |
| `finance` | R3, R4 | student accounts, follow-up ranking and its refusals, invoices, fee structures, take a payment, payments list, discount rules; collection notes are `fixme` until slice R4 is deployed |
| `presence-activity-documents` | R2, R3 | presence heartbeat and visibility (teacher coarse, hidden, leaders), 200-id cap, activity log, document upload to scan to read and delete, staff-only uploads. EICAR test is `test.fail` until the scanner enforces |
| `landing-calendar-dock` | FE batch 1 | Today page per role, calendar controls and keyboard, phone dock, dark mode, 360 px, parent and student portals |

Writes are small and undone: attendance is set to present, documents are deleted, the parent's
presence is restored. Update the `fixme` and `test.fail` lines as each wave lands.
