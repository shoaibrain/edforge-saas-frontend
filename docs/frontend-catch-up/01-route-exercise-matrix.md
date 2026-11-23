# 01 · Route exercise matrix

Walk these routes in the built-in browser on the **internal test tenant**. Each row names:
- the URL;
- the component that renders it (traced from the router on `main` `8196d7b`);
- the backend contract;
- what to exercise;
- what to expect.

Most findings come from code; the **Expect (from code)** column says what the walk should confirm. Record each row as `confirmed`, `differs: …` or `not reachable`.

**Watch the network panel.** These responses mean a frontend bug:
- **403 `{"message":"Missing Authentication Token"}`**: the route is not in the API spec (wrong method or path).
- **404 JSON** from a service: the path is wrong.
- **An error rendered as an empty list or zeros:** a contract violation.

**Read only.** Rows marked ✋ write data. Exercise those only on test records the owner names, after the owner's OK for that one action.

Paths: `S` = `apps/shell/src`, `P` = `apps/people/src`, `A` = `apps/academics/src`, `F` = `apps/finance/src`, `FS` = `packages/finance-services/src`. Handoff references (01 §A, 02 §2.3, …) point at shoaibrain/edforge#1534 `docs/frontend-handoff/`.

## 1. Users & Access (handoff 01 §A)

| URL | Component | Backend contract | Exercise | Expect (from code) |
|---|---|---|---|---|
| `/settings/access` | `S/router.tsx:560` → `S/pages/settings/people.tsx` (marked "legacy"; not linked from the sidebar or the Settings page) | `GET /users` (TenantAdmin): wrapped `{items, lastEvaluatedKey?, hasMore, partial?}`; rows carry `accountStatus` (`invited\|expired\|active\|disabled`) and `schoolRoles[]` | Load; page through; filter by role and status; search | The status filter offers `pending\|active\|inactive\|suspended`, with no `accountStatus`, no expired state and no per-school roles. KPI tiles count loaded rows only (`people.tsx:649`) |
| same, row ⋯ → Change role ✋ | `ChangeRoleModal` (`people.tsx:126`) → `S/services/users.service.ts:455` | `PATCH /users/{id}/global-role` with **`{globalRole}`** → `{userId, previousRole, newRole, sessionsRevoked}`; self or same-role changes get a 409 with no code | **Do not submit.** Read the code and the request body | Sends `{newRole}`, so it is wrong. The toast uses axios's generic message (`S/hooks/useUsers.ts:54`) |
| same, bulk bar → Change role ✋ | `S/components/people/BulkChangeUserRoleModal.tsx:93` | as above | code only | Same `{newRole}` bug, once per user |
| invitations | — | `GET` and `POST /users/{id}/invitations` | — | No UI |
| user creation | `S/services/users.service.ts:428`; onboarding `InviteTeamStep.tsx:69`; people `CreateUserModal.tsx:187` | `POST /users` with the `Idempotency-Key` header; `EMAIL_IN_USE`, `LAST_TENANT_ADMIN`, `SELF_DEACTIVATION_FORBIDDEN` | code only | No idempotency key. People sends `globalRole: 'TenantUser'`, shell sends `'StandardUser'`: check against shared-types |

## 2. Staff (handoff 01 §C)

| URL | Component | Backend contract | Exercise | Expect (from code) |
|---|---|---|---|---|
| `/people/staff` | `P/router.tsx` → `P/routes/staff.tsx` (`StatBand` + `P/components/staff/StaffTable.tsx`) | `GET /staff` wrapped; items carry `accessStatus` (`none\|invited\|active\|disabled`) and may be `projection:'directory'`; `GET /staff/summary?schoolId=` gives KPIs | Load; filter by role; page through; sign in as a non-leader if the owner provides one | KPIs come from the loaded page (no `/staff/summary`). "System access" is `!!userId` with hardcoded English (`AccessChip.tsx`). No `employmentStatus` filter UI |
| `/people/staff/$staffId` | `P/routes/staff/detail.tsx` (tabs at :142–151) | full record vs directory projection; HR tabs get 403 `STAFF_RECORD_RESTRICTED` | Open each tab | No projection handling. HR tabs may show raw errors for a non-leader |
| detail → History → Update status ✋ | `P/components/staff/EmploymentHistory.tsx:117` → `P/services/staff.service.ts:209` | **`PATCH /staff/{id}/employment-status[?dryRun=true]`**: a union response, `{outcome:'planned'\|'scheduled', plan}` or the staff record; `INVALID_EMPLOYMENT_TRANSITION` carries `allowed[]` | **Do not submit.** Open the modal; read the status options | Sends **POST**, so it fails with a 403 or 404. Offers every status regardless of the current one. The response is ignored |
| detail → Assignments → end ✋ | `EditAssignmentModal` → `DELETE /staff/{id}/assignments/{aid}` | returns **500 in prod until #1527** | code only | The 500 shows as a generic error |
| detail → Security tab | `P/services/people.service.ts:331` | `GET /users/{uid}/security`, `/security/sessions`; `POST /sessions/user/{uid}/revoke-all` | Load only | Lists sessions. Do **not** press "Terminate all" |
| delete or archive ✋ | drawer → `DELETE /staff/{id}` | now an **archive**: 409 `STAFF_EMPLOYMENT_NOT_ENDED` unless `?terminate=true` | code only | The copy says "Delete". The 409 has no copy |
| `/people/staff/new` | `P/routes/staff/new.tsx` → `StaffWizard` (`EmploymentStep.tsx:156`) | `POST /staff/with-user`; `temporaryPassword` will be refused once `inviteOnlyAccounts` is on | Walk the steps without submitting | No password input, but the DTO forwards `temporaryPassword` (`staff-wizard.utils.ts:234`). Copy says the password is auto-generated |
| `/people/new` | `P/routes/new.tsx` | — | Load | A stub: submit only logs (`:83–95`) |
| Give login | — | `POST /staff/{id}/account` | — | No UI |

## 3. Students and guardians (handoff 01 §D–E)

| URL | Component | Backend contract | Exercise | Expect (from code) |
|---|---|---|---|---|
| `/academics/students` | `A/router.tsx` → `A/components/school/students/StudentsTab.tsx` (PulseBand :196) | `GET /academics/students`: items carry `hasLogin` and each guardian's `linkStatus`; `sort`, `total=true` | Load; search by a guardian's name; sort | No `hasLogin` and no `linkStatus` shown |
| `/academics/students/$studentId?tab=overview\|profile\|enrollment\|family\|demographics` | `A/routes/students/$studentId.tsx:55–61, 265–306` | `GET /academics/students/{id}` may return `historical: true` for a former school | Open each tab; open a transferred-out student if one exists | No historical banner. 403 renders `PermissionDenied` and 404 `NotFound` |
| family tab | `A/components/students/profile/FamilyTab.tsx:78–201` | guardian `linkStatus` (`linked\|invited\|missing\|failed`) + `linkFailureCode`; repair-link `POST …/guardians/{gid}/repair-link` | Expand a guardian row | Shows a `hasPortalAccess` tag. "Grant portal access" chains `POST /users/parent-accounts` + `link-guardian` (`useStudents.ts:459`) instead of repair-link |
| create student login | — | `POST /academics/students/{id}/account` → `{loginStatus}` | — | No UI. `useCreateStudentAccount` (`useStudents.ts:511`) hits `/users/student-accounts` and has no callers |
| guardian directory | — | `GET /academics/schools/{id}/guardians` | — | No UI (the closest is `?tab=families`, which shows billing families) |

## 4. Roles, Security, Audit (handoff 01 §B, §G, §H)

| URL | Component | Backend contract | Exercise | Expect (from code) |
|---|---|---|---|---|
| `/settings/security-policies` | `S/router.tsx:566` → `S/pages/settings/rbac-security.tsx` | `GET /roles/defaults`; `GET /users/me/permissions` → `schools[]`; per-school `POST/PATCH/DELETE /users/{id}/roles/{schoolId}`, change; `DELETE` needs `{reason}` | Load both tabs; network: is `/roles/defaults` or `/users/me/permissions` called? | The matrix is the static `ROLE_PERMISSIONS`. Permissions are computed on the client (`packages/abac/src/engine.ts:28`) from `/users/me`. Only assign exists (`AssignUserModal.tsx:55`) |
| `/settings/security` → Password ✋ | `S/pages/settings/security.tsx:207` → `users.service.ts:571` | **removed from the server.** Use Amplify `updatePassword` | **Do not submit.** Code only | `POST /users/{id}/security/change-password` → 403 "Missing Authentication Token" |
| same → Sessions | `security.tsx` | `GET /users/{id}/security/sessions` → `{sessions, total, currentSessionId?}` | Load. Do **not** revoke | Lists sessions |
| same → Login history | `security.tsx:592` | `GET …/login-history` → `{entries, total, hasMore, nextCursor}` | Load more | Paginates on `nextCursor` |
| MFA | `S/pages/settings/security-post-mvp.tsx:70` (`MfaSetupModal`) | server routes removed; Amplify TOTP | — | Not mounted anywhere |
| session registration | `S/hooks/useSessionLifecycle.ts` (mounted at `S/router.tsx:183`) | `POST /users/{me}/security/sessions` after sign-in; heartbeat `PATCH` | Network on sign-in | One POST, then a PATCH every 5 min |
| audit | — (school audit log only: `/settings/organization/schools/$schoolId?tab=audit-log`) | `GET /audit/people`, `GET /users/{id}/timeline` | — | No people audit and no timeline |

## 5. Portals (handoff 01 §F, contract 6)

| URL | Component | Backend contract | Exercise | Expect (from code) |
|---|---|---|---|---|
| `/parent-portal` | `S/router.tsx:820` → `S/pages/parent-portal/ParentPortalLayout.tsx` + `S/hooks/useParentChildren.ts:33` | 503 `SCOPE_UNAVAILABLE` must show an error, never "no children"; own-family `GET /academics/students/{id}/family` | Needs a parent test login (ask the owner) | Errors, empty results and non-parents all render "No Children Found" (`ParentPortalLayout.tsx:73`). Only the primary role is checked. No family view |
| `/student-portal` | `S/router.tsx` | scope rules, as above | Needs a student test login | — |

## 6. Classrooms (handoff 02 §2.3, §2.12, §3)

| URL | Component | Backend contract | Exercise | Expect (from code) |
|---|---|---|---|---|
| `/academics/classrooms` (`?tab=classrooms\|gradebook\|policies\|attendance`) | `A/routes/classrooms/index.tsx` → `ClassroomsTab`, `GradebookTab`, `PoliciesTab`, `AttendanceTab` | `GET /academics/sections` (new `status` filter); section responses carry `status`, `meetings`, `staff` | Load each tab | Roster PDF and "message teachers" are stubs (`ClassroomsTab.tsx:368, 374`) |
| `/academics/classrooms/$sectionId?tab=people&mode=add` ✋ | `$sectionId.tsx:310` → `PeopleTab.tsx:152` → `A/components/classrooms/people/AddStudentsWorkspace.tsx:119` | `POST /academics/sections/{id}/students`: 400 **`STUDENT_NOT_ENROLLED_FOR_YEAR`**, 409 **`ENROLLMENT_CHANGED`**, 409 `SECTION_STUDENT_ALREADY_ENROLLED`, 400 `SECTION_AT_CAPACITY` | Open the picker. Is a student without this year's school enrollment offered as "Can join"? Do not add unless the owner names a test student | The picker ignores school enrollment for the year (`lib/add-students.ts:96–125`). The row note shows the server's message; no code handling. "Move here" is a stub (`:270`) |
| `/academics/students/$studentId?tab=enrollment` → Add to classroom ✋ | `A/components/students/profile/AddToSectionModal.tsx:83` | as above | Open the modal | Every 409 reads "already rostered". Double toast |
| `/academics/sections/$sectionId/roster`, `/academics/rostering` (not in the sidebar) | `A/router.tsx:344, 351` | as above | Load | Double toasts. `rostering/index.tsx:647` clears every pending change on a partial failure |
| `/academics/classrooms/$sectionId/edit` | `A/components/classrooms/classroom-page/ClassroomFormPage.tsx` | `POST /sections/{id}/close` is **live, ends every membership, and reopen does not restore them** | Scroll to the bottom; look, don't press | **A "Close classroom" section is visible** (`:920`), and its button is a stub (`:939`). It must be hidden until `acadSectionClosedLock` is on and #1532 is fixed |
| classroom page ⋯ menu | `A/components/classrooms/ClassroomActionsMenu.tsx:60` → `?mode=close` → `CloseClassroomPage.tsx:211` | as above | Open the menu; don't pick it | "Close classroom" is visible |
| classroom → remove a student ✋ | `PeopleTab.tsx:91`, `StudentPanel.tsx:242` → `academics.service.ts:856` | `DELETE …/students/{sid}` takes an optional body `{reason?, endDate?}` | code only | The client can't send a body (`A/lib/api.ts:228`) |
| `?tab=progress&mode=attendance` | `TakeAttendanceStep.tsx:212` | `DELETE /academics/section-attendance/:date/:sectionId/:studentId` is live | Open | "Clear mark" is a stub |

## 7. Curriculum (handoff 02 §2.2)

| URL | Component | Backend contract | Exercise | Expect (from code) |
|---|---|---|---|---|
| `/academics/curriculum` (`?tab=courses\|grade-levels\|standards`) | `CoursesTab`, `GradeMapTab`, `StandardsTab` | `GET /academics/courses` now excludes archived courses and offering rows, and returns `total` | Load; compare the count with before | Count computed in the browser (`routes/curriculum/index.tsx:49`). "Make inactive" is a stub (`CoursesTab.tsx:177`) |
| `/academics/curriculum/create`, `/$courseId/edit` ✋ | `CourseFormPage.tsx:358–388` | never send `archived` (400 `COURSE_ARCHIVE_NOT_ENABLED`); 409 `COURSE_CODE_TAKEN` | Fill in without saving; watch the stubbed checks | No `archived` in the payload. Validate and code availability are stubs (`:201–206`) |
| `/academics/curriculum/$courseId` ⋯ Activate/Deactivate ✋ | `A/routes/curriculum/$courseId.tsx:604` | `isActive:false` with active sections → 400 `COURSE_HAS_ACTIVE_SECTIONS` (`meta.sectionCount`) | Don't press | Generic error toast |

## 8. Attendance (handoff 02 §2.6)

| URL | Component | Backend contract | Exercise | Expect (from code) |
|---|---|---|---|---|
| `/academics/classrooms?tab=attendance` | `AttendanceTab.tsx` | `GET /academics/attendance/overview`: numbers recomputed under the counting policy | Load; note the figures | Numbers may differ from before; check the labels |
| `/academics/classrooms?tab=attendance&mode=report` | `AttendanceTab.tsx:125` → `A/components/school/attendance/MonthlyReport.tsx` | **`GET /academics/attendance/monthly-report?calendarMonth=YYYY-MM` (school calendar, BS)**, `attendance:export`; 503 `MONTHLY_REPORT_INCOMPLETE` → "try again" | Load; pick a month; network | Months are forced to Gregorian (`:73`). Figures come from `POST /attendance/iemis-export` (a side-effecting write). The BS stub fires a toast (`:67`) with the wrong path |

## 9. Grades and exams (handoff 02 §2.7–2.8)

| URL | Component | Backend contract | Exercise | Expect (from code) |
|---|---|---|---|---|
| `/academics/classrooms?tab=policies` → Make default ✋ | `A/components/school/policies/PoliciesTab.tsx:68` | one atomic default; 400 `POLICY_DEFAULT_REQUIRED` / `POLICY_DEFAULT_INACTIVE`, 409 `POLICY_DEFAULT_CONFLICT` | Don't press | Two PATCHes in a row (new default on, then old default off): the first can 409 |
| `?tab=policies&mode=edit` ✋ | `PolicyEditor.tsx:127–152` | strict body; `INVALID_GRADING_POLICY_FIELDS` + `meta.fields` | Open; don't save | Sends `gpaScale` while it is stubbed. Errors are swallowed (`:149`) |
| `?tab=gradebook`, classroom `?tab=progress&mode=marks\|finalize` | `GradebookTab`, `RecordMarksStep`, `FinalizeStep` | `GET /grades/section/:id` is a bare array without `limit` or cursor (already handled, `academics.service.ts:1628`) | Load | OK |
| `/academics/exams`, `/academics/exams/$examId` | `ExamsModule`, `ExamDetailModule` | no new routes; result-card letters for exams closed after the deploy | Load | Not redesigned yet |

## 10. Settings: years, bell schedules (handoff 02 §2.1)

| URL | Component | Backend contract | Exercise | Expect (from code) |
|---|---|---|---|---|
| `/settings/organization/schools/$schoolId?tab=academic-setup` → Years → edit ✋ | `school-detail.tsx:720` → `S/pages/settings/tabs/AcademicSetupTab.tsx:217` → `S/services/tenant.service.ts:571` | the spec has **`PUT /schools/{s}/academic-years/{y}`** only | Open edit; don't save; code check | Sends **PATCH**, which gets a 403 "Missing Authentication Token" |
| same → Set current ✋ | `AcademicSetupTab.tsx:240` → `tenant.service.ts:612` | 409 `SINGLE_HOLDER_CONTENDED` → retry once | Don't press | No retry. The toast reads "Request failed with status code 409" |
| same → Bell schedule → set default ✋ | `AcademicSetupTab.tsx:2808` → `S/hooks/useBellSchedules.ts:111` | as above | Don't press | No retry |
| `/academics/calendar` (not in the sidebar) → set current ✋ | `A/routes/calendar/index.tsx:331` → `A/services/school.service.ts:110` | as above | Don't press | No retry |
| departments, tenant | `tenant.service.ts:488` (`updateDepartment`, PUT), `:88` (`updateTenant`, PUT) | the spec has PATCH | code only | Both send PUT. Neither has callers today |

## 11. Finance (handoff 03)

| URL | Component | Backend contract | Exercise | Expect (from code) |
|---|---|---|---|---|
| `/finance/payments/record` | `F/router.tsx` → `take-payment/TakePaymentPage` | `POST /finance/schools/:s/payments/manual` with `discounts[]`, `discountReason` and `idempotencyKey`; Principal or TenantAdmin only | Open; don't record | `main` has no discount control. #585's preview has it |
| `/finance/invoices/$invoiceId` | `F/routes/billing/invoices/$invoiceId.tsx:303` | bulk-send routes **don't exist**; jobs poll `GET /finance/jobs/:id` | Open; press Send reminder | Shows a "coming soon" toast (`:194`). The drawer is mounted but can't open |
| invoices or payments → bulk PDF export ✋ | `BulkPdfExportDrawer`, `BulkReceiptPdfExportDrawer` → `FS/hooks/useFinanceJob.ts` | 202 `{jobId}`; poll `/finance/jobs/:id`; 409 `ACTIVE_EXPORT_ALREADY_RUNNING` | Optional, with the owner's OK | Polls the right path |
| `/finance/invoices/generate?mode=batch` ✋ | `F/components/billing/bill/useBillMany.ts:101` | over 25 students → 202 job | code only | Polls through `getAsyncBulkJob('invoices')` → `/finance/jobs/:id` |
| `/finance/accounts/$studentId` statement | statement and ledger views | ledger entry type **`discount`** | Load | The type union lacks `discount` |
| no screen | — | credit notes (5 routes), discount rules (5), bulk-cancel drafts, reconcile, fee-structure overrides, per-student agreements | — | P3 |

## 12. Cross-cutting checks during the walk

- **Revoked session:** the owner revokes this browser's session from another device. The next call from people, academics or finance gets a 401 "Session has been revoked". Expect, from code: shell signs out (`S/lib/api.ts:43`); the people, academics and analytics clients only redirect; finance (`@edforge/api-client`, not shared between apps) likely does neither.
- **Errors by code:** in the network panel, check that 4xx bodies carry `code`. Note every toast that shows a raw server message or "Request failed with status code …".
- **Language:** switch to ne on Staff, Classrooms and Take a payment; note untranslated strings.
