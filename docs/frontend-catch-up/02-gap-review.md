# 02 · Gap review by module

**Baseline:** frontend `main` `8196d7b`, against the backend contract in shoaibrain/edforge#1534. These findings come from reading the code. The browser walk ([01](01-route-exercise-matrix.md)) confirms or corrects each row; record the result in the **Walk** column.

Columns:
- **Not shown**: the backend allows it, the UI doesn't show it.
- **Shown wrongly**: the UI contradicts the new contract.
- **Missing**: no screen at all.

Paths: `S` = `apps/shell/src`, `P` = `apps/people/src`, `A` = `apps/academics/src`, `F` = `apps/finance/src`.

## Platform Core

### Users & Access (`/settings/access` → `S/pages/settings/people.tsx`)

**Not shown**
- `accountStatus` (`invited`, `expired`, `active`, `disabled`) as a filter and a badge.
- Invitation resend and re-issue, and the invitation history.
- Per-school `schoolRoles` on each row.
- Idempotent create (`Idempotency-Key`).
- The user timeline.

**Shown wrongly**
- The global-role change sends `{newRole}` instead of `{globalRole}` (`S/services/users.service.ts:455`), so every role change fails.
- The status model is `pending | active | inactive | suspended` (`users.service.ts:45`), with no expired state.
- KPI tiles count loaded rows only.
- Error toasts show axios's generic message (`S/hooks/useUsers.ts:54`).
- Users are created as `TenantUser` in people (`P/components/staff/CreateUserModal.tsx:187`) but `StandardUser` in shell. One of them is wrong against the shared-types enum.
- The route is "legacy" and unlinked (`S/router.tsx:560`).

**Missing**
- The invitation UI.
- Copy for the refusals `LAST_TENANT_ADMIN`, `SELF_DEACTIVATION_FORBIDDEN`, `EMAIL_IN_USE`, `ACCOUNT_ALREADY_ACTIVE` and `ACCOUNT_DISABLED`.
- Navigation to the page.

**Walk:**

### Staff (`/people/staff*`)

**Not shown**
- `/staff/summary` KPIs.
- `accessStatus`.
- Give login (`POST /staff/{id}/account`).
- Lifecycle: dry-run preview, schedule, the allowed next statuses, rehire.
- Archive.
- Locked fields with a `use` hint (`STAFF_FIELD_NOT_EDITABLE`).
- The directory projection for non-leaders.

**Shown wrongly**
- `POST …/employment-status`: the backend has PATCH only (`P/services/staff.service.ts:209`).
- The status response is ignored (`P/components/staff/EmploymentHistory.tsx:117`).
- Every status is offered, whatever the current one.
- "Delete" is really an archive, and can return a 409.
- KPIs are counted from the loaded page.
- "System access" is `!!userId`, in hardcoded English (`AccessChip.tsx`).
- `temporaryPassword` is still plumbed through (`staff-wizard.utils.ts:234`).
- Ending an assignment returns 500 until #1527, with no clear message.

**Missing**
- Give login.
- Archive and rehire.
- The summary band.
- `/people/new`, which is a stub (`P/routes/new.tsx:83`).

**Walk:**

### Students (`/academics/students/$studentId`)

**Not shown**
- `hasLogin`, and **Create student login** (`POST /academics/students/{id}/account`).
- The historical view for a former school.
- Contact masking for a restricted co-guardian.

**Shown wrongly**
- "Grant portal access" chains `POST /users/parent-accounts` and `link-guardian`, instead of repair-link (`A/hooks/useStudents.ts:459`).
- It shows `hasPortalAccess`, not `linkStatus` (`A/components/students/profile/FamilyTab.tsx:78`).
- `useCreateStudentAccount` hits `/users/student-accounts` and has no callers (`useStudents.ts:511`).

**Missing**
- The login action.
- The historical banner.
- `linkStatus` badges, with failure reasons.

**Walk:**

### Guardians

**Not shown**
- The school guardian directory (`GET /academics/schools/{id}/guardians`): search, a `linkStatus` filter, masked contacts.
- Repair-link.

**Missing**
- The directory page. `?tab=families` shows billing families, not guardians.

**Walk:**

### Roles (`/settings/security-policies` → `S/pages/settings/rbac-security.tsx`)

**Not shown**
- `GET /roles/defaults`.
- `GET /users/me/permissions` `schools[]`.
- Per-school role change and end, with a reason.
- `DELEGATION_DENIED` reasons.

**Shown wrongly**
- The matrix comes from the static `ROLE_PERMISSIONS`.
- `can()` is computed on the client from `/users/me` assignments (`packages/abac/src/engine.ts:28`), not from the server's `schools[]`.

**Missing**
- Per-school role management beyond assign.

**Walk:**

### Security (`/settings/security` → `S/pages/settings/security.tsx`)

**Not shown**
- MFA through Amplify.
- Admin revoke-all for a user, from this page. It exists on the staff detail Security tab.

**Shown wrongly**
- **Change password calls a removed route** (`users.service.ts:571`), so it fails today.
- The server-route MFA and avatar calls are dead (`users.service.ts:507–608`).

**Missing**
- MFA setup. `MfaSetupModal` exists but is not mounted (`security-post-mvp.tsx:70`).

**Walk:**

### Audit

**Not shown**
- `GET /audit/people`.
- `GET /users/{id}/timeline`.

**Missing**
- Both views.

**Walk:**

### Parent portal (`/parent-portal`)

**Not shown**
- The own-family view, `/academics/students/{id}/family`.

**Shown wrongly**
- A 503 `SCOPE_UNAVAILABLE`, any other error, an empty result and a non-parent user all render "No Children Found" (`S/pages/parent-portal/ParentPortalLayout.tsx:73`).
- Only the primary role is checked (`S/hooks/useParentChildren.ts:33`).

**Missing**
- The family view.

**Walk:**

## Academics

### Classrooms

**Not shown**
- These live routes (S3 prep): close and reopen, move, roster PDF, batch enroll, `eligible-students`, `/sections/check`, `/availability`, `/identifier-availability`, impact.
- Clearing one attendance mark (live).

**Shown wrongly**
- **Close classroom is visible**, as a stub, on the edit page (`A/components/classrooms/classroom-page/ClassroomFormPage.tsx:920`) and in the ⋯ menu (`A/components/classrooms/ClassroomActionsMenu.tsx:60`). It must stay hidden until `acadSectionClosedLock` is on and #1532 is fixed.
- The roster picker ignores the student's school enrollment for the year (`lib/add-students.ts:96`).
- Enroll errors are not read by code (`AddStudentsWorkspace.tsx:119`).
- Every 409 reads "already rostered" (`AddToSectionModal.tsx:83`).
- Double toasts on the legacy roster pages.
- A partial failure on `/rostering` clears every pending change (`rostering/index.tsx:647`).
- Remove-student can't send a body (`A/lib/api.ts:228`).

**Missing**
- Nothing for P0. S3 screens are in [05](05-flag-readiness.md).

**Walk:**

### Curriculum

**Not shown**
- Live validate and code availability (S2).
- Usage and impact.
- The archived filter (S2).
- Grade-level rules.

**Shown wrongly**
- The list ignores `total` (`routes/curriculum/index.tsx:49`).
- Archived courses will drop out of the form's duplicate-code checks (`useAllSchoolCourses`).
- `COURSE_HAS_ACTIVE_SECTIONS` and `COURSE_CODE_TAKEN` are not read by code.

**Missing**
- The archive UI (S2, behind the allowlist).

**Walk:**

### Attendance

**Not shown**
- `GET /attendance/monthly-report` and its downloads.
- Chronic absence.
- The school calendar.
- Clearing a mark.

**Shown wrongly**
- The monthly report computes from `POST /attendance/iemis-export`, a side-effecting write, on Gregorian months (`A/components/school/attendance/MonthlyReport.tsx:67–73`).
- Its stub points at the wrong path.

**Missing**
- Nothing.

**Walk:**

### Grades and exams

**Not shown**
- Bulk unfinalize, and assessment PATCH and DELETE (S4).

**Shown wrongly**
- Make default sends two PATCHes in a row (`A/components/school/policies/PoliciesTab.tsx:68`), which risks `POLICY_DEFAULT_CONFLICT` or two defaults.
- `gpaScale` is sent while it is stubbed.
- The editor swallows errors (`PolicyEditor.tsx:149`).

**Missing**
- The lock and Unfinalize UI (S4).

**Walk:**

## Finance

**Not shown**
- Credit notes, discount rules, bulk-cancel drafts, reconcile, fee-structure overrides, the per-student agreement list.
- The ledger `discount` entry type.

**Shown wrongly**
- `packages/finance-services/src/services/async-bulk-jobs.service.ts` calls 4 routes that don't exist.
- The reminder drawer is mounted, but it can't open (`F/routes/billing/invoices/$invoiceId.tsx:194, 303`).
- The finance remote uses `@edforge/api-client`, which isn't shared between apps (`packages/config/src/mf-shared.ts`). Shell's 401 handling probably doesn't run for finance calls.

**Missing**
- Screens for the routes listed in Not shown.
- The counter discount, which is in progress on #585.

**Walk:**

## Settings (shell)

**Shown wrongly**
- **Academic-year edit sends PATCH. The backend has PUT only** (`S/services/tenant.service.ts:571`; the spec defines `get` and `put` on `/schools/{s}/academic-years/{y}`). Editing a year fails today.
- `updateDepartment` sends PUT; the backend expects PATCH (`:488`).
- `updateTenant` sends PUT; the backend expects PATCH (`:88`).
- Set-current year and set-default bell have no retry. A 409 reads "Request failed with status code 409" (`AcademicSetupTab.tsx:250`).
- `deleteAcademicYear` has no backend route and no callers.

**Walk:**

## Cross-cutting

| Gap | Where |
|---|---|
| No client reads the envelope `code`, except finance. People and academics `parseApiError` drop it. | `P/services/people.service.ts:64`, `A/services/academics.service.ts:131` |
| Branching on `errorCode` | `S/components/settings/school-wizard/SchoolWizard.tsx:241`, `AcademicSetupTab.tsx:1355` |
| Branching on message text | `A/components/enrollment/EnrollExistingStudentModal.tsx:175`, `A/hooks/useSchool.ts:94` |
| No `VERSION_CONFLICT` handling anywhere | — |
| No revoked-session sign-out outside shell | `apps/{people,academics,analytics}/src/lib/api.ts` (they only redirect) |
| No 503 handling | — |
| No frontend flag mechanism | see [05](05-flag-readiness.md) |
| No `backendPending` in people or shell | `packages/ui/src/components/page-kit/backend-pending.ts` exists to reuse |
