# 04 · P0 build spec

P0 is five PRs, built in this order, one at a time:
- each starts from a fresh branch off `origin/main`, in its own worktree;
- each is checked on its Vercel preview against the internal test tenant before it is marked ready;
- the owner merges.

The copy below was approved with the plan. A string the walk finds wrong is corrected on the PR.

Paths: `S` = `apps/shell/src`, `P` = `apps/people/src`, `A` = `apps/academics/src`, `F` = `apps/finance/src`, `FS` = `packages/finance-services/src`.

## Shared infra (ships in the first PR that needs it)

| Id | What | Where |
|---|---|---|
| I1 | **Error reader:** `readApiError(err) → { status, code?, message, payload }`, where `payload` holds the top-level `params`, `meta`, `reason`, `allowed`, `fields`, `use`, `runningJobId`, …; also `isCode(err, …codes)`. The finance contract is the reference: `F/lib/api-validation-errors.ts` (`extractApiErrorCode`). Then extend the people and academics `parseApiError` to carry `code` and `payload` | `packages/api-client/src/index.ts`; `P/services/people.service.ts:64`; `A/services/academics.service.ts:131` |
| I2 | **Flag allowlist:** `ACAD_UI_FLAGS: Record<AcadFlag, 'off' \| 'internal' \| 'all'>`, every flag `'off'` at first. `'internal'` matches the tenant ids in the Vercel env `VITE_INTERNAL_TENANT_IDS`, so none go in the repo. Hook: `useAcadFlag(name)`. See [05](05-flag-readiness.md) | `packages/config/src/acad-flags.ts` (new) |
| I3 | **`backendPending` for people and shell:** an instance of `createBackendPending` with each app's own `PendingEndpoint` union | `packages/ui/src/components/page-kit/backend-pending.ts` → `P/lib/backend-pending.ts`, `S/lib/backend-pending.ts` |

## P0-1 · shared-types bump

- **Pins.** Change `@aibrains/shared-types` from `^0.97.0` to `^0.105.1` in:
  - `apps/shell`, `apps/people`, `apps/academics`, `apps/analytics`, `apps/finance`;
  - `packages/types`, `packages/forms`, `packages/date-utils`, `packages/ui`.

  The root, `finance-services`, `identity-services` and `api-client` don't declare it.
- **Zod.** Keep `zod` at `~3.24.4`. The root `pnpm.overrides` and the shared-types peer both require it.
- **Install.** Run `pnpm install`. The lockfile should then resolve `0.105.1(zod@3.24.4)` for every importer.
- **Type breaks.** Fix any 0.97 → 0.105 type break where it occurs. Don't widen types or add `any`.
- **Gates.** Typecheck, lint, vitest, plus `pnpm --filter @edforge/{shell,people,academics,analytics,finance} build`. The build catches Module Federation breaks.

## P0-2 · Calls to removed or mismatched routes

**Employment status**

Files: `P/services/staff.service.ts:209`, `P/hooks/useStaff.ts:255`, `P/components/staff/EmploymentHistory.tsx:117`.

- Send `apiPatch`, typed from `staffLifecycleResultSchema`.
- Branch on whether the response has `outcome`:
  - no `outcome`: the change was applied;
  - `scheduled`: say it is scheduled.
- Offer only the allowed next statuses:
  - `active` → `terminated`, `resigned`, `retired`, `suspended` or `on_leave`;
  - `on_leave` → `active`, `terminated`, `resigned`, `retired` or `suspended`;
  - `suspended` → `active`, `terminated`, `resigned` or `retired`;
  - `terminated`, `resigned` or `retired` → `active` (a rehire).
- Map these codes:
  - `INVALID_EMPLOYMENT_TRANSITION`: list `allowed[]`;
  - `SCHEDULED_TRANSITION_PENDING`;
  - `SELF_LIFECYCLE_FORBIDDEN`;
  - `EMPLOYMENT_STATUS_CHANGED`: reload.
- The dry-run preview comes in P1-3.

| Key | en | ne |
|---|---|---|
| status.applied | Status changed. | स्थिति परिवर्तन भयो। |
| status.scheduled | Scheduled for {{date}}. | {{date}} का लागि तय गरियो। |
| status.invalid | This change isn't allowed from the current status. Allowed: {{allowed}}. | हालको स्थितिबाट यो परिवर्तन मिल्दैन। मिल्ने: {{allowed}}। |
| status.pending | A change is already scheduled for this staff member. | यस कर्मचारीका लागि एउटा परिवर्तन पहिले नै तय भइसकेको छ। |
| status.self | You can't change your own employment status. | तपाईं आफ्नै रोजगारी स्थिति परिवर्तन गर्न सक्नुहुन्न। |

**Global role**

Files: `S/services/users.service.ts:455`, `S/hooks/useUsers.ts:54`, `S/components/people/BulkChangeUserRoleModal.tsx:93`.

- Send `{globalRole}`.
- When the response has `sessionsRevoked`, the toast says the user's sessions were signed out.
- A 409 with no `code` shows the server message, not axios's.
- `TenantUser` vs `StandardUser`: check which one the shared-types enum uses, and fix the side that's wrong.

| Key | en | ne |
|---|---|---|
| role.changed | Role changed. They were signed out and must sign in again. | भूमिका परिवर्तन भयो। उहाँ साइन आउट हुनुभयो र फेरि साइन इन गर्नुपर्छ। |

**Change password**

Files: `S/pages/settings/security.tsx:207`, `S/services/users.service.ts:571`.

- Add `changePassword(old, new)` in `packages/auth`, built on Amplify `updatePassword` from `aws-amplify/auth`.
- Branch on `error.name`, never on the message: `NotAuthorizedException` (wrong current password), `InvalidPasswordException` (policy), `LimitExceededException`.
- Delete the server call.

| Key | en | ne |
|---|---|---|
| password.wrongCurrent | Your current password is wrong. | तपाईंको हालको पासवर्ड मिलेन। |
| password.policy | The new password doesn't meet the rules. | नयाँ पासवर्ड नियमअनुसार छैन। |
| password.limit | Too many attempts. Try again later. | धेरै पटक प्रयास भयो। पछि फेरि प्रयास गर्नुहोस्। |

**MFA**

- Move the setup and verify calls to Amplify: `setUpTOTP`, `verifyTOTPSetup`, `updateMFAPreference` and `fetchMFAPreference`, in `packages/auth`.
- Rewire `MfaSetupModal` (`S/pages/settings/security-post-mvp.tsx:70`) to them, but leave it **unmounted** until the P1-7 design is approved.
- Delete the server MFA calls (`users.service.ts:584–608`).

**Avatar**

- Delete `getAvatarUploadUrl`, `uploadAvatar` and `removeAvatar` (`users.service.ts:507–550`). There is no backend route and no caller.

**Tenant service** (`S/services/tenant.service.ts`)

| Function | Change |
|---|---|
| `updateTenant` (`:88`) | Send PATCH |
| `updateDepartment` (`:488`) | Send PATCH |
| `updateAcademicYear` (`:571`) | Send **PUT**, because the spec has `get` and `put` only. This fixes year edits in `AcademicSetupTab.tsx:217` |
| `deleteAcademicYear` (`:626`) | Delete it. There is no route and no caller |

**Finance bulk jobs**

- Unmount `BulkSendInvoiceReminderDrawer` (`F/routes/billing/invoices/$invoiceId.tsx:303`).
- Turn Send reminder into a finance `backendPending` stub, replacing `notifyComingSoon`.
- After confirming they have no callers, delete:
  - D1–D4 in `FS/services/async-bulk-jobs.service.ts`;
  - the unmounted `BulkSendStatementsDrawer` and `BulkAdjustBalanceDrawer`;
  - their types.
- Every job poll goes to `GET /finance/jobs/:id` through `getFinanceJob` (`FS/services/bulk-pdf-export.service.ts:115`). Move `useBillMany`'s `waitForJob` (`F/components/billing/bill/useBillMany.ts:101`) onto it.
- **Backend gap to list on the PR:** there are no bulk-send routes.

**Tests:** the method and body of each call, and the three branches of the employment-status union, with MSW at the wire shape.

## P0-3 · Error contract

**Revoked session.** A 401 whose message is "Session has been revoked" comes with no `code`.
- Add `onSessionRevoked()` to `packages/auth`. It:
  - signs out of Amplify;
  - clears the auth store and the `edforge-auth` cookie;
  - sends the user to `/login?reason=revoked`;
  - shows a toast on the login page.
- Wire it into:
  - shell (`S/lib/api.ts:43`);
  - the people, academics and analytics axios clients (`apps/*/src/lib/api.ts`), which today only redirect;
  - an interceptor installer exported by `@edforge/api-client`, which the finance remote calls when it mounts, so finance is covered whether or not the module is shared.

**Version conflict.** `VERSION_CONFLICT`, `STUDENT_CHANGED` and `ENROLLMENT_CHANGED` call `onVersionConflict(queryClient, keys)`, which refetches the entity and shows a toast. The user saves again; nothing is resubmitted automatically. Wire it first on the user, staff and student edit forms.

**Scope unavailable.** 503 `SCOPE_UNAVAILABLE` in the parent portal (`S/pages/parent-portal/ParentPortalLayout.tsx`, `S/hooks/useParentChildren.ts`):
- show `ErrorState` with Retry instead of "No Children Found";
- detect Parent through `schoolRoles`, not only the primary role;
- move the hardcoded English to i18n.

**Branch on `code`.**
- Replace `errorCode` in `S/components/settings/school-wizard/SchoolWizard.tsx:241` and `AcademicSetupTab.tsx:1355`.
- Replace message matching in `A/components/enrollment/EnrollExistingStudentModal.tsx:175` and `A/hooks/useSchool.ts:94`.

**Cursors.** They are already passed through unchanged. Add an `INVALID_CURSOR` fallback that reloads the first page in the paginated hooks: `S/hooks/usePaginatedQuery.ts`, `P/hooks/usePaginatedQuery.ts` and `FS/hooks/useFinancePaginatedQuery.ts`.

**Ending a staff assignment (#1527).** It returns 500 until the fix lands. Show the explicit message below.

| Key | en | ne |
|---|---|---|
| session.revoked | You were signed out on this device. Sign in again. | यस उपकरणबाट तपाईं साइन आउट हुनुभयो। फेरि साइन इन गर्नुहोस्। |
| conflict.reloaded | Someone else changed this. We reloaded it; check and save again. | अरू कसैले यो परिवर्तन गर्नुभयो। हामीले फेरि लोड गर्‍यौं; हेरेर फेरि सेभ गर्नुहोस्। |
| scope.unavailable | We couldn't load your children's records just now. Try again shortly. | अहिले तपाईंका नानीहरूको विवरण लोड गर्न सकिएन। केही बेरपछि फेरि प्रयास गर्नुहोस्। |
| scope.retry | Try again | फेरि प्रयास गर्नुहोस् |
| list.cursorReset | The list changed. Showing it from the start. | सूची परिवर्तन भयो। सुरुदेखि देखाइँदैछ। |
| assignment.endFailed | Ending this assignment isn't working right now. It's a known issue being fixed; nothing was changed. | यो जिम्मेवारी अन्त्य गर्न अहिले मिलिरहेको छैन। यो ज्ञात समस्या हो र समाधान हुँदैछ; केही परिवर्तन भएको छैन। |

**Tests:** for each client, a 401 "Session has been revoked" triggers the sign-out; the 503 shows the error state; the conflict triggers a refetch.

## P0-4 · Academics with every flag off (handoff 02 §3)

**Roster**

Files: `A/components/classrooms/people/AddStudentsWorkspace.tsx:119`, `A/components/students/profile/AddToSectionModal.tsx:83`, `A/routes/sections/roster.tsx`, `A/routes/rostering/index.tsx`.

- Branch on `code`:
  - `STUDENT_NOT_ENROLLED_FOR_YEAR`: show the copy and link to the student's enrollment tab;
  - `ENROLLMENT_CHANGED`: reload the student;
  - `SECTION_STUDENT_ALREADY_ENROLLED`: count it as success;
  - `SECTION_AT_CAPACITY`: show the seats.
- Remove the duplicate toasts.
- Invalidate the student list after an enroll.
- Fix the partial-failure reset in `rostering/index.tsx:647`.
- The `eligible-students` picker is S3, not P0.

**Exits**

- After a withdraw, transfer or no-show, invalidate the section rosters and counts. Exits now remove students from classrooms.

**Courses**

- A payload test proves no write sends `archived`.
- `COURSE_HAS_ACTIVE_SECTIONS` shows `meta.sectionCount` (`A/routes/curriculum/$courseId.tsx:604`).
- Read `COURSE_CODE_TAKEN` by its code.
- The tab count uses the list's `total`; `getCourseTotalFromPages` already exists (`A/hooks/useCourses.ts:110`).

**Grading policies**

Files: `A/components/school/policies/PoliciesTab.tsx:68`, `PolicyEditor.tsx:127`.

- Make default sends one PATCH, `{isDefault:true}`; the server moves the default atomically.
- Map `POLICY_DEFAULT_REQUIRED`, `POLICY_DEFAULT_INACTIVE`, `POLICY_DEFAULT_CONFLICT` (reload) and `INVALID_GRADING_POLICY_FIELDS` (`meta.fields`).
- Stop sending `gpaScale` while it is stubbed.
- Stop swallowing errors (`:149`).

**Single holder**

- Retry once on `SINGLE_HOLDER_CONTENDED`, then show the toast below. This covers:
  - set-current year: `AcademicSetupTab.tsx:240` and `A/hooks/useSchool.ts:134`;
  - set-default bell schedule: `S/hooks/useBellSchedules.ts:111`;
  - the default bell schedule on create;
  - the default calendar's codeless 409.
- `SINGLE_HOLDER_TOO_MANY` shows an admin message.

**Monthly report** (`A/components/school/attendance/MonthlyReport.tsx`)

- Read `GET /academics/attendance/monthly-report?schoolId&academicYearId&calendarMonth&format=json`. `calendarMonth` is in the school's own calendar: BS through `monthsOfYear(…, calendarSystem)`, not the forced `'gregorian'` at `:73`.
- Show `throughDate`, `schoolDays`, `missingClassroomDays`, `reportingIdMissingCount` and `reportingGradeUnmappedCount`.
- Export with `format=auto`.
- On 503 `MONTHLY_REPORT_INCOMPLETE`, `SCHOOL_CALENDAR_INCOMPLETE` or `ARCHETYPE_UNAVAILABLE`, ask to try again; never show zeros.
- Remove the stub (`A/lib/backend-pending.ts:32`). Stop using the `iemis-export` POST as a read.
- Hide the menu entry without `attendance:export`.

**Close classroom**

- Hide it on the edit page (`ClassroomFormPage.tsx:920`) and in the ⋯ menu (`A/components/classrooms/ClassroomActionsMenu.tsx:60`), behind `useAcadFlag('acadSectionClosedLock')`.
- Make `?mode=close` redirect to the classroom while the flag is off.

**Remove student**

- `apiDelete(url, body?)` (`A/lib/api.ts:228`) sends `{ data: body }`. Send `{reason}` where the UI collects one.

| Key | en | ne |
|---|---|---|
| roster.notEnrolledForYear | Enroll this student at the school for this year first. | पहिले यो विद्यार्थीलाई यस वर्षका लागि विद्यालयमा भर्ना गर्नुहोस्। |
| roster.enrollmentChanged | This student's enrollment just changed. We reloaded it. | यो विद्यार्थीको भर्ना भर्खरै परिवर्तन भयो। हामीले फेरि लोड गर्‍यौं। |
| roster.atCapacity | This classroom is full ({{seats}} seats). | यो कक्षा भरिएको छ ({{seats}} सिट)। |
| course.hasActiveSections | {{count}} classrooms still use this course. Close or move them first. | {{count}} कक्षाले अझै यो पाठ्यक्रम प्रयोग गर्छन्। पहिले ती बन्द गर्नुहोस् वा सार्नुहोस्। |
| policy.defaultRequired | Choose another default first. | पहिले अर्को पूर्वनिर्धारित छान्नुहोस्। |
| policy.defaultInactive | An inactive policy can't be the default. | निष्क्रिय नीति पूर्वनिर्धारित हुन सक्दैन। |
| holder.contended | Another change was saving at the same time. Try again. | एकै समयमा अर्को परिवर्तन सेभ हुँदै थियो। फेरि प्रयास गर्नुहोस्। |
| holder.tooMany | This school has more than one current setting. Ask an administrator to fix it. | यस विद्यालयमा एकभन्दा बढी हालको सेटिङ छ। प्रशासकलाई मिलाउन भन्नुहोस्। |
| report.incomplete | The report isn't ready yet. Try again shortly. | प्रतिवेदन अझै तयार छैन। केही बेरपछि फेरि प्रयास गर्नुहोस्। |

**Tests:**
- payloads: no `archived`; a single default PATCH; a DELETE with a body;
- the single-holder retry happens once;
- each roster code is handled;
- the monthly report path and its BS `calendarMonth`.

## P0-5 · Counter discount, finishing #585

Work in a worktree off `design/fin-counter-discount` and push to that branch. First reply on #585 that you have read the brief. Follow the brief:

1. Bump finance to `^0.105.1`. This is not needed if P0-1 has merged; then merge `main` instead.
2. Cap each line before tax: `round2(amount × quantity) − discount`.
3. Offer only eligible lines: they have a `feeStructureId`, are not `isCustom`, and have no `agreementId`.
4. Reduce the total by the tax-inclusive amount, per line: `reduction = (before + tax(before)) − (after + tax(after))`. Add the shared fixture test from the brief, which matches the backend's `planCounterDiscount`.
5. Remove the B11 stub and its `PendingEndpoint`.
6. When a discount clears an invoice, send that invoice in `applications` with `amount: 0`. Keep one stable `idempotencyKey` per action.
7. Map each refusal code to en and ne copy, and point it at its row through `params.lineItemId` and `params.invoiceId`.
8. Show discounts on the receipt as "not money received". Add the ledger `discount` type.
9. Accountants see no control.

Then post the evidence checklist from the brief on #585 and mark it ready.
