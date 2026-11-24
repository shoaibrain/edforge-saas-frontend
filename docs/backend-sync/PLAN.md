# Backend sync: the UI meets the deployed backend

Integration branch `epic/backend-sync`, one draft PR into `main`. Tracker: #615. Spike sub-issues: #616–#635.

This file is the brief for the three track sessions. Read it top to bottom before the first slice.

## How work lands

- **Each track works down its slice list in order.** Each slice branches off the **previous slice of the same track**. The first slice branches off `origin/epic/backend-sync`. Name slices `sync/<track>-<n>-<slug>`, for example `sync/platform-1-server-permissions`.
- **Every slice PR targets `epic/backend-sync`**, never `main` or a sibling branch. Open it with `gh pr create --base epic/backend-sync`. While earlier slices are unmerged, its diff includes them. That is expected; the slices merge in order.
- **One slice = one PR**, with as many commits as needed. No Claude attribution in commits or PR text.
- **The PR body** carries:
  1. Refs: the spike sub-issue.
  2. A trace: URL → router → page → component.
  3. What each item does.
  4. The gates' output.
  5. A preview checklist (what to click and what to see).
  6. **Test writes needed**: the production writes a reviewer must make to validate. The owner approves these in one batch, so nothing is written to production without that approval.
  7. "Not done, and why".
- **Never** merge anything, push to `main`, flip a flag, publish a package or touch the backend repo. Don't sign in to production or write production data.
- Branch from the latest `origin/epic/backend-sync` (or your previous slice). If `epic/backend-sync` moves, rebase your open slice on it.

## Gates (every slice, all must pass)

```
pnpm install --frozen-lockfile
pnpm turbo typecheck --concurrency=2
pnpm turbo lint --concurrency=2          # 0 errors
pnpm exec vitest run <touched apps/packages> --maxWorkers=2
bash scripts/build-deploy.sh             # the full Vercel build; never trust the turbo cache
```

Every new string goes in both `en` and `ne`.

## Contract rules

- **Errors:** read them with `readApiError` / `isCode` (`packages/api-client/src/errors.ts`) and branch on `code`, never `errorCode`. Show the server's refusals in plain words. Test refusals with a real envelope mocked at `apiGet`/`apiPost`, not at the service.
- **Lists:** they come back as `{ items, lastEvaluatedKey, hasMore, total?, partial? }`. Page with the cursor. Never treat a partial or capped read as a total.
- **Writes:**
  - Creates send `Idempotency-Key`, from `IdempotencyKeys.keyFor` (`packages/api-client/src/idempotency.ts`).
  - Updates handle `VERSION_CONFLICT` (`packages/ui/src/components/page-kit/version-conflict.ts`).
- **Academics Wave 1 schemas are not in a published shared-types version yet** (0.106.0 is unpublished). Define them as local types in one `types/wave1.ts` per app, with a header saying to delete them when shared-types 0.106.0 is published. Don't bump the shared-types pin.
- **Flags:**
  - Flag-gated writes go behind `useAcadFlag('<flag>')` (`packages/abac/src/acad-flag.ts`, allowlist `packages/config/src/acad-flags.ts`). Leave every allowlist entry at `off`.
  - Refusal codes are handled with no flag check.
  - A disabled feature flag answers 409 `<X>_DISABLED` with `meta.flag`. Course archive is the exception: it answers 400 `COURSE_ARCHIVE_NOT_ENABLED`.
- **Stubs:** when you connect one, delete its entry from `lib/backend-pending.ts` / `lib/classroom-checks.ts`. Leave only stubs whose endpoint is not live, or is parked.
- **Route traps:**
  - A new route component must be reached from the router. Verify by reading the parent's render block, not the file name.
  - Service URLs get route-shape tests that assert the exact `apiGet` / `apiPost` URL and params.
- **Wording and scope:** no archetype-specific terms in generic UI (say "Export", not a specific government form name). No mobile layout work. No ids, emails, real names or tokens in GitHub text or screenshots.
- **Comments:** the default is none. Write one only when the *why* is not obvious.

## Design and aesthetic: copy what is approved, don't invent

Before your first slice, read:
- `docs/design-system/README.md`
- `docs/design-system/page-recipes.md`
- `docs/design-system/component-states.md`
- `docs/design-system/forms.md`

Then study these shipped pages and reuse their structure and components:

- **Settings grammar**, as in Users & Access: `apps/shell/src/pages/settings/people.tsx`, `apps/shell/src/components/users-access/*`.
  - Settings teal.
  - Crayons only for states, always with a word.
  - The breadcrumb names the page, with a screen-reader-only `<h1>`; no page title.
  - A pulse band (`StatBand`).
  - The toolbar: `SearchPill`, `PillSelect` and a List/Cards `SegmentedControl`.
  - Row quick actions, plus a "More actions" menu.
- **Finance:**
  - `apps/finance/src/components/billing/agreements-list/*` (list, band, quick look);
  - `invoice-detail/*`, including `AdjustChargeDialog.tsx` (approver + switch + idempotency);
  - `student-account/*`;
  - `configuration/fee-form/FeeFormPage.tsx` (form page).
- **Academics:**
  - `apps/academics/src/components/school/classrooms/*`;
  - `components/classrooms/classroom-page/*`;
  - `components/curriculum/course-page/*`.
- **Page kit:** `packages/ui/src/components/page-kit/*`, with `StatBand`, `PillSelect`, `SearchPill`, `SegmentedControl`, `QuickLookPanel` and version-conflict.

**Rules:**
- Use design-system tokens and primitives, so lint's `no-arbitrary-tailwind-values` passes with no exemptions.
- Copy uses short domain words in sentence case and says what happens ("Invite sent. It lasts until …").
- Every list has its empty, failed and partial states.
- Show dates through `@edforge/date-utils` (`schoolDateParts`, `formatSchoolDate`): BS first, with AD beneath.
- Before adding a new component, look for one in `packages/ui`.

## Owner decisions already made

- **Student count everywhere = enrolled this year**, i.e. enrollment records for the current academic year with status enrolled/active. Not student records.
- **Removing an account:** **Disable** (`PATCH /users/{id}` `{status}`) is the main action. **Delete** is a separate, confirmed action, offered only for accounts that never signed in.
- **Dates:** BS first, AD beneath, until the owner decides otherwise.
- **New screens follow the design system above.** No canvas is needed unless a surface has no existing pattern; if it doesn't, say so in the PR.

---

## Track 1: Platform (`apps/shell`, `apps/people`, `packages/abac`, `packages/api-client`, `packages/auth`)

**1 · Server permissions (#617)**
- **Fetch the server's view.** Add a `['myPermissions']` query for `GET /users/me/permissions` in `apps/shell/src/lib/shell-context.tsx`, next to the `userProfile` query. Its shape is `{userId, globalRole, isFullAccess, schools[{schoolId, roles[], permissions[]}]}`. Permission strings look like `resource:action,action` or `resource:*`.
- **Extend `ABACContextValue`** (`packages/abac/src/hooks.ts`) with `isFullAccess` and `permissionsBySchool`.
- **`can()`** (`packages/abac/src/engine.ts`) checks the server set for the active school first. It falls back to `ROLE_PERMISSIONS` only while the query is missing or failed.
- **Move the imperative callers onto the context.** The 9 `can(user, …)` callers in the shell include sidebar gating in `useSecureNavItems.ts`.
- **Add a drift test** against a `/roles/defaults` fixture. Note any frontend resource name with no server equivalent.
- **Users & Access** (`pages/settings/people.tsx:72`) is gated on TenantAdmin, because `GET /users` is TenantAdmin-only.

**2 · Role context and the parent portal**
- **Header.** Send `X-Role-Context` from the request interceptor in `packages/api-client/src/index.ts`. It covers academics calls only; the values are `Staff | Parent | Student`.
- **Parent portal.** `apps/shell/src/hooks/useParentChildren.ts` sends `Parent`. Use `GET /academics/students/{id}/family` for the own-family view.
- **Codes:** `SCOPE_UNAVAILABLE` (503, "try again"), `INVALID_ROLE_CONTEXT` and `ROLE_CONTEXT_NOT_HELD`.

**3 · Dead links**
- `apps/shell/src/hooks/useGettingStarted.ts:154` points to `/finance/billing/fee-structures`; fix it to the real fee-structures route.
- `:145` points to `/settings/security/users`; point it at `/settings/access`.

**4 · Users & Access person drawer (UA2, #618)**
- **Pattern:** `QuickLookPanel`. A row click opens it; keyboard and Escape work.
- **Detail:** `GET /users/{id}`.
- **School roles:**
  - read with `GET /users/{id}/roles` → `{schoolRoles[]}`;
  - add with `POST /users/{id}/roles`;
  - change with `POST /users/{id}/roles/{schoolId}/change` `{newRole}`;
  - end with `DELETE /users/{id}/roles/{schoolId}`, body `{reason}` (`apiDelete` accepts `config.data`);
  - codes: `DELEGATION_DENIED` (with `reason`), `ROLE_READ_FORBIDDEN`, `VERSION_CONFLICT`.
- **Invitations:** `GET /users/{id}/invitations` → `{items[kind, sentAt, sentBy, expiresAt]}`. Resend is disabled for active accounts, with the reason shown.
- **Devices:**
  - list with `GET /sessions/user/{id}` → `{sessions,total}`;
  - "Sign out everywhere" (confirmed) with `POST /sessions/user/{id}/revoke-all` → `{revokedCount}`. A version already exists in `apps/people/src/services/people.service.ts`; reuse or move it.
- **Access timeline:** `GET /users/{id}/timeline?limit&cursor` → `{items, lastEvaluatedKey, hasMore, incomplete?}`, with `kind` = `audit|invitation|sign_in|sessions_revoked`. Build it as a reusable timeline component (slice 8 reuses it) with "Show older".
- **Footer:** Disable account… confirmed (`PATCH /users/{id}` `{status}`). Codes: `LAST_TENANT_ADMIN`, `SELF_DEACTIVATION_FORBIDDEN`.
- **Plumbing:** add detail keys to `userKeys` (`hooks/useUsers.ts`).

**5 · Invite a person (UA3)**
- **The dialog** sits on the Users & Access header and asks for: email, first and last name, global role (Standard user / Tenant admin), and an optional school + school role.
- **Calls:** `POST /users` with an `Idempotency-Key`, then the role assignment. The invitation email is sent by the server on create; confirm this in the backend handoff and say so in the PR.
- **Refusals:** `EMAIL_IN_USE` ("find the person in the list"), `INVALID_IDEMPOTENCY_KEY`, `IDEMPOTENCY_KEY_REUSE_WITH_DIFFERENT_BODY`.
- **Done:** a toast with the invite expiry, using the school calendar.
- **Also:** remove the password from `apps/people/src/components/staff/wizard/staff-wizard.utils.ts:234`.

**6 · Role change notice and refusal copy (UA4 + UA5)**
- **Global role change** (the existing `ChangeRoleModal`):
  - the gold notice: the person is signed out on every device, and unsaved work in an open tab is lost;
  - the toast reads `sessionsRevoked`;
  - in-place refusal copy for `LAST_TENANT_ADMIN`, `SELF_DEACTIVATION_FORBIDDEN`, `DELEGATION_DENIED`, `VERSION_CONFLICT`, `EMAIL_IN_USE`, `ACCOUNT_ALREADY_ACTIVE`, `ACCOUNT_DISABLED`.
- **Row "More actions":** Change role, Disable / Enable, and Delete only for accounts that never signed in. Remove Activate and Suspend.

**7 · Staff lifecycle (#619, `apps/people`)**
- **Change employment status.** First a preview with `PATCH /staff/{id}/employment-status?dryRun=true` → `{outcome:'planned', plan}`. Then apply now or schedule. Extend `UpdateStatusModal` in `components/staff/EmploymentHistory.tsx`.
- **Give login.** `POST /staff/{id}/account` `{}` → `{userId, outcome: created|linked, accessStatus}`. Shown on staff detail (`routes/staff/detail.tsx:639`).
  - Codes: `STAFF_ALREADY_HAS_LOGIN`, `USER_LINKED_TO_OTHER_STAFF`, `STAFF_USER_LINK_CONFLICT`.
- **Archive.** `deleteStaff` takes `?terminate=true` where it applies. Map `STAFF_EMPLOYMENT_NOT_ENDED` and `STAFF_ALREADY_ARCHIVED` in `routes/staff.tsx` and `BulkDeleteStaffModal.tsx`.
- **Locked fields.** `EditStaffModal.tsx` stops editing role and employment status. Show 400 `STAFF_FIELD_NOT_EDITABLE`, whose `fields[{field,use}]` tells the user where to change each field instead.
- **Access chip** (`lib/staff-access.ts`): disabled for resigned and retired, not just terminated.
- **Remove** the "Security score" on staff detail.

**8 · MFA and audit (#623)**
- **The sign-in TOTP challenge first.** `apps/shell/src/components/layout/LoginPage.tsx` handles the Amplify TOTP sign-in step with a code entry; without it, enrolling MFA locks people out.
- **Then enrolment in Settings → Security:**
  - mount `MfaSetupModal` (`pages/settings/security-post-mvp.tsx`);
  - wire `startTotpSetup`, `confirmTotpSetup`, `disableTotp` and `getMfaPreference` from `packages/auth`;
  - read the state from `getMfaPreference`.
- **People audit:** `GET /audit/people?userId|staffId|studentId|schoolId&from&to&limit&cursor`. A Principal must pass `schoolId`. Codes: `PEOPLE_AUDIT_FORBIDDEN`, `INVALID_CURSOR`. Use the slice 4 timeline component, and make diffs readable (no raw JSON).
- **Academics audit:** the same viewer for `GET /academics/audit`.

## Track 2: Academics (`apps/academics`)

**1 · One student count (#620, #632)**
- The Students tab headline is "enrolled this year", from the server: the same source as Home's `totalStudents` (`/academics/dashboard/overview`) or the year's enrollment summary.
- `getStudents` (`services/academics.service.ts` ~:402) sends `total=true`, so `getTotalFromPages` reads a real total.
- Remove the browser recount in `components/school/students/StudentsTab.tsx` and `useStudentsData.ts`.

**2 · Courses (#625)**
- Connect these in `components/curriculum/course-page/CourseFormPage.tsx:201`:
  - `POST /academics/courses/validate`;
  - `GET /academics/courses/code-availability`;
  - `GET /academics/courses/{id}/impact`.
- In `components/school/curriculum/CoursesTab.tsx:177`:
  - `GET …/usage`;
  - "Make inactive" via PATCH `isActive`.
- Grade-level rules from `GET /academics/grade-level-rules`.
- The course list's `total`, `gradeLevel` and `archived` queries.

**3 · Classrooms (#624)**
- **Checks.** Connect `CLASSROOM_PENDING` (`lib/classroom-checks.ts`): `POST /academics/sections/check`, `GET …/identifier-availability`, `GET …/availability`, `GET /sections/{id}/impact` (slow, so load it lazily).
- **New section shape** in `ClassroomFormPage.tsx`:
  - a meetings editor for `meetings[]`, following the form grammar;
  - `staff[]` with positions;
  - `educationalEnvironment`, `instructionLanguage`, `effectiveDate`.
- **Roster PDF:** `GET /sections/{id}/roster.pdf` with `Accept: application/pdf`, from `RosterWorkspace.tsx` and `ClassroomsTab.tsx`.
- **Students:**
  - `POST /sections/{id}/students/batch`;
  - `POST …/move` (`AddStudentsWorkspace.tsx:274`);
  - an eligible-students picker from `GET /sections/{id}/eligible-students`;
  - `GET …/grade-mismatches`.
- **Close / Reopen stays behind `useAcadFlag('acadSectionClosedLock')`**, as it already is. Don't expose it.

**4 · Students (#620)**
- **Enrollment:**
  - admissions: `…/years/{y}/admissions`;
  - re-enroll: `…/students/{id}/re-enroll` (`AddStudentPage.tsx:347`);
  - movements: `/schools/{s}/movements`.
- **Duplicates:**
  - candidates from `/students/duplicate-candidates`;
  - a merge **dry run** (`POST /students/{id}/merge` with `dryRun`). Apply goes behind `useAcadFlag('acadStudentMerge')`.
  - The `StudentQuickLook.tsx:147` stub belongs to merge.
- **List:** sort and guardian-phone search (`hasPhone`).
- **Login state:**
  - show `hasLogin` on `ProfileHeader.tsx` and `StudentQuickLook.tsx`;
  - **Give login** → `POST /academics/students/{id}/account?schoolId=` `{email?}` → `{loginStatus: invited|linked}`. Fix the wrong path in `createStudentAccount` (`academics.service.ts:2063`).
  - Codes: `STUDENT_LOGIN_EXISTS`, `STUDENT_EMAIL_REQUIRED`, `STUDENT_ACCOUNT_CONFLICT`.
- **Historical record:** a banner when `GET /academics/students/{id}` returns `historical:true`, listing `enrollmentsAtSchool[]`.

**5 · Families, guardians and import (#621, #628)**
- **Import** (`ImportStudentsPage.tsx:231,248`):
  - a dry run with `POST /students/import` `dryRun`, plus `background` and `enrollInAcademicYearId`;
  - jobs from `/students/import/jobs`;
  - mappings from `/schools/{s}/import-mappings`;
  - an outcome table per row.
- **Families:**
  - search with `/schools/{s}/families/search`;
  - sibling dismissals with `POST /sibling-dismissals`, replacing the localStorage version in `FamiliesTab.tsx:117`.
- **Guardian directory.** `GET /academics/schools/{id}/guardians?search&linkStatus&limit&cursor`. Contacts are masked. Code: `GUARDIAN_DIRECTORY_STAFF_ONLY`.
- **Link status.** Show `linkStatus` on `components/students/profile/FamilyTab.tsx`.
  - Replace the two-call "Grant access" (`useGrantPortalAccess`) with `POST …/students/{sid}/guardians/{gid}/repair-link?schoolId=`, then re-fetch.
  - Codes: `GUARDIAN_NOT_FOUND`, `REPAIR_LINK_FORBIDDEN`, `UNKNOWN_USER`.
- **Shared contacts** (`AddStudentPage.tsx:668`) go behind `useAcadFlag('acadSharedContacts')`.

**6 · Grades and attendance (#626, #627)**
- **Policies:** `gpaScale`, `schemeType` and `divisions` in `components/school/policies/PolicyEditor.tsx:133,139`.
- **Grades:**
  - `POST /grades/unfinalize/bulk`, with the action in the gradebook / `FinalizationWizard`;
  - `PATCH` / `DELETE /grades/assessments/{id}`.
- **Attendance:**
  - clear a mark with `DELETE /section-attendance/{date}/{sectionId}/{studentId}` (`TakeAttendanceStep.tsx:212`);
  - chronic absence from `/attendance/chronic`, instead of the browser calculation in `AttendanceTab.tsx`.
- **Stubs to delete:** the dead `GET /academics/grades/summary` (the real route is `/grades/overview`), and the unused attendance-overview stub.

**7 · Flag-gated screens (Chunk E).** Each is behind its `useAcadFlag`, leaves the allowlist `off`, and handles its `_DISABLED` code. One slice per group:
- **(a) Courses and classrooms:**
  - course archive, with an archived filter and unarchive (`acadCourseArchive`; it can't be undone once the flag is on, so show a confirm);
  - a closed-classroom banner and Reopen (`acadSectionClosedLock`);
  - the register toggle `keepsDailyRegister` (`acadRegisterSections`).
- **(b) Students:**
  - a roll-number editor (`PUT /sections/{id}/roll-numbers`, at most 98 per request; `acadRollNumbers`);
  - merge apply with a preview (`acadStudentMerge`);
  - the test-record control (`acadTestRecords`).
- **(c) Gradebook:**
  - pre-primary "not judged" (`acadPrePrimaryUnjudged`);
  - staff write controls and codes `GRADE_OTHER_SECTION`, `SECTION_STUDENT_NOT_ENROLLED` (`acadSectionStaffWrite`);
  - the re-derive warning (`acadRederiveLetters`);
  - `TERM_FINALIZED` and `COURSE_ARCHIVED`, handled always.
- **(d) Content:**
  - a standards browser and import (reads are live; writes are `acadStandards`), replacing `StandardsTab.tsx`;
  - student documents and the transfer certificate (presigned upload; `acadStudentDocuments`, `acadTransferCertificate`), replacing the `AddStudentPage.tsx:543` tiles;
  - classwork schedule and attachments (`acadClassworkSchedule`, `acadClassworkAttachments`).

## Track 3: Finance and Home (`apps/finance`, `packages/finance-services`, Home in `apps/shell/src/components/home` + `hooks/useHomeData.ts`)

Read draft PR #639 first. It is parked because it was lossy. Reuse its plumbing (`summary.ts`, the per-period `useDashboardSummary`, its tests), but **not** its overview rewrite.

**1 · Totals that are right today (#629, partial)**
- **Payments tiles** from `GET /finance/schools/{s}/payments/summary?from&to`: school-timezone days, net of refunds, with a `truncated` flag. They replace the full payment read at `routes/billing/payments/index.tsx:61`. `usePaymentsSummary` already exists in `packages/finance-services/src/hooks/usePayments.ts`.
- **Take a payment, "today":** count and net from the same route with `from=to=today`. Cash by method and the last payment time wait on backend B12; don't show them yet.
- **Overview:** `draftTotals`, `agreementCoverage`, aging, `byFeeType` and the year totals, from one summary call with `academicYear`. Add the missing fields to the frontend `DashboardSummary` type.
- **Month strips:** label "billed in" vs "due in".
- **Keep** the browser-side "billed twice" and "not billed" signals. Moving them waits on backend B12 (`duplicateCharges`, `notBilledThisPeriod`).

**2 · Home: one definition per metric (#632)**
In `AdminCommandCenter.tsx` / `useHomeData.ts`:
- **Students:** enrolled this year.
- **Attendance:** "Taken in X of Y classrooms", from `attendance/overview` `sectionsWithAttendance` / `totalSections`, instead of 0.0% before anyone has marked.
- **Active classrooms:** counted the same way as the Classrooms list.
- **Outstanding fees:** the same source and label as Finance "Owed now" (`student-accounts/summary`).

**3 · Credit notes (#630)**
- **Endpoints:** under `/finance/schools/{s}/credit-notes`:
  - `POST` (create);
  - `GET` list (filters `status`, `type`);
  - `GET /{id}`;
  - `POST /{id}/apply`;
  - `DELETE /{id}` (cancel, 204).
- **Create:** `studentId, amount, currency, type ∈ scholarship|grant|fee_waiver, description, fundingSource?, effectiveDate, expiryDate?`. It needs a concession approver: 403 `APPROVER_REQUIRED`, so gate the button with `useIsConcessionApprover`.
- **Apply:** `invoiceId, amount, idempotencyKey`. The key is a uuid **in the body**.
  - Codes: 404 `CHARGE_ADJUSTMENTS_DISABLED`; 400 `CREDIT_NOTE_NOT_ACTIVE`, `_BALANCE_EXCEEDED`, `_TYPE_NOT_APPLICABLE`, `_NOT_EFFECTIVE`, `_EXPIRED`, `_STUDENT_MISMATCH`, `_CURRENCY_MISMATCH`; 409 `IDEMPOTENCY_KEY_REUSED`, `CONCURRENT_UPDATE`.
  - The messages already exist in `lib/finance-error-messages.ts` and `payments.json`.
- **UI:**
  - a list page like `agreements-list/*`;
  - an apply dialog like `AdjustChargeDialog.tsx`;
  - a per-student panel in `student-account/AccountAside.tsx`. It pages the list and filters in the browser, because the server has no `studentId` filter yet; note that in the PR.

**4 · Discount rules (#630)**
- **Endpoints:** the 5 routes under `/finance/schools/{s}/discount-rules`.
- **Body:** `name, academicYearId, type percentage|fixed, value, applicableFeeTypes[≥1], condition, priority, maxDiscountAmount?`.
- **Sibling only.** Only `condition.type='sibling'` is accepted; anything else returns 400 `DISCOUNT_RULE_TYPE_NOT_SUPPORTED`, so build a sibling-only form.
- **Warning:** invoice generation applies these rules, so the form states that it changes what gets billed.
- **Pattern:** `configuration/fee-structures.tsx` + `fee-form/FeeFormPage.tsx`.

**5 · Drafts tray (#630)**
- **Count:** the draft count from `draftTotals`, instead of reading the whole year (`BillStudentsPage.tsx:84,138-143`).
- **Bulk cancel:** `POST /finance/schools/{s}/invoices/bulk-cancel-drafts` `{olderThanDays?, academicYear?, dryRun?}`. `dryRun` defaults to true, and the response is `{matched, cancelled, dryRun, sample[]}`.
  - Show the dry run first (how many, plus a sample), then confirm.
  - It can't target specific invoices; say so in the copy.
  - Check whether `academicYear` takes the year name or its id, and say which in the PR.
- **Pattern:** the bulk-issue confirm in `invoices-month/useInvoiceActions.tsx`.

**6 · Review repeats (#630)**
- **The list:** school-wide, built on `flag=same_fee` (`invoices-month/invoice-view.ts`). Bulk cancel of the unpaid copies uses the `BillNotices.tsx` loop.
- **The copy:** make the "nothing is billed twice" wording true.

**7 · Smaller finance items**
- **Student agreements list:** `GET /finance/students/{id}/agreements?schoolId&status`, near `AccountAgreementCard.tsx`.
- **Audit bulk export:** `GET /finance/audit/bulk-export?from&to&schoolId&operatorId&eventType`.
- **Agreement detail** (`routes/billing/agreements/$agreementId.tsx:105`) stops reading every school payment.

**Not built:** payment reconcile (no gateway configured), fee overrides (no create path) and refund requests (parked).
