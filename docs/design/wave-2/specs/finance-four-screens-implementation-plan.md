# Finance redesign: implementation plan

Approved 2026-11-20 by the owner.

## Summary

Eleven stacked frontend tickets (D0, F0a, F0b, F1–F8) rebuild Invoices, Payments, Bill students and Take a payment on the approved Finance canvas, with no backend deploy.

- **What ships:** Invoices and Payments by month, one Bill students page for one child or the whole school, and one Take a payment counter for a child or a family. The mode switches, the reminder drawer and about 3,000 lines of replaced components go.
- **How it is built to last:** the Wave 1 page kit moves into `@edforge/ui` so every app draws from one copy; every number has one definition in `lib/finance` with tests; route files stay thin; the URL holds the view.
- **How it ships:** one PR per ticket into the Wave 2 epic `design/wave-2-finance`, each checked on its own Vercel preview with the owner signed in, then the epic to `main` and a production smoke.
- **Backend:** ten requests (B1–B10), none blocking; each has a stopgap and sits behind the waiting-on-backend toast.
- **After:** the rest of Finance (Student accounts first), then the rest of the platform, each through canvas, approval, plan and tickets.

An independent review checked this plan against the boards and both repos on 2026-11-20. It found two errors that would have mis-stated money (Late counted drafts through `isOverdue`; cash change could be sent as payment and land on an old balance) and fifteen smaller gaps (school terms are grading periods; calendar and currency must follow the tenant; permissions; payment history has no date filter; send endpoints don't exist). All are fixed in the sections below.

## The approved design

The owner approved the Finance canvas on 2026-11-20 at Version 24, after an independent review and the owner's comment rounds. Seven boards replace four production screens, and two of those screens lose their mode switch.

| Board | Replaces (production route) | What it locks in |
| --- | --- | --- |
| Invoices · by month | `/finance/invoices` | One Pulse band: year, Due \| Issued, the 12 BS months as an open chart, page actions in the band's header row. Band sections: Due in the month (issued only), Late across the school, To do all year. Pill filters with a Month filter tied to the chart. Status chips that add up, Late as a separate toggle. Table with paid meter, still owed and BS due date. Quick look with Take a payment, View account and a PDF button. Selection bar. |
| Payments · by month, by day | `/finance/payments` | Same band: cash, bank and cheque per month, drawer today (cash in minus cash refunded), To check flags (same payment twice, part refunded, voided). Rows grouped by day, with tick boxes per row, per day and for all. Method chip under the amount. Quick look with Receipt PDF. |
| Bill students · one child | `/finance/invoices/generate` (One student) | One page for any mix of students, families and grades. Account card linking to the student account. Billing calendar: Year band, the school's terms as bands, 12 BS months marked billed, now or to come. Generated invoice label. Fee list grouped by the server's resolution. Paper preview with the due-date chip. Dock with due presets and Issue. |
| Bill students · whole grades | `/finance/invoices/generate` (Batch) | The same page with grade tokens: per-fee reach (38 of 40), one invoice per month when several months are picked, per-grade totals, "Their accounts" roster, confirm before issuing many. |
| Take a payment · one child, a family, a family paying one invoice | `/finance/payments/record` (One student \| Family payment) | One counter. Brothers and sisters as chips. Money panel first: amount and presets on one row, method pill switch, received-on date, split by child, receipt plan. Owed table with oldest-first allocation, duplicates left out, "Only this". Summary ledger with a duplicate alert. Cash over-payment shows change to give back; other methods cannot over-pay. |

The tenant header, title row and tabs are gone from Invoices and Payments: Invoices, Payments and Student accounts are separate pages reached from the Finance menu. Every PDF action uses one red PDF button. The canvas, its notes (what was found live, what changes, data and backend asks) and the review log are the reference for detail; where the board and this plan disagree, the board wins and the plan is fixed.

The boards will be exported to static HTML into `docs/design/wave-2/finance/` in the frontend repo, the way Wave 1 did, so implementers on another account can open them without a claude.ai link.

## What exists today and what is wrong

The four screens are about 2,650 lines in four route files plus about 20 child components, each with its own header, filters and counting, and two of them split one job into two modes. Traced on frontend `origin/main` from `apps/finance/src/router.tsx` (basepath `/finance`) to the components, and walked live on Scoggins on 2026-11-20.

| Screen (route) | Today (files) | Problems found |
| --- | --- | --- |
| Invoices (`/invoices`) | `routes/billing/invoices/index.tsx` (929 lines): `PageHeader`, `StatBand`, `AttentionCorner`, `TanstackDataTable`, `SelectionContextBar`; `useInvoicesInfinite`, `useDashboardSummary` | Captions count the loaded page ("50+"); no month view; Overdue filter shows rows badged Partially Paid (overdue is a flag); grand total shown, not what is owed; AD first with BS in brackets; table scrolls sideways at 1440; ticking a row pushes the table down; three money formats; 648 drafts hidden in a dropdown; a "send reminder" drawer for a feature that does not exist |
| Generate (`/invoices/generate`, `?mode=batch`) | `generate.tsx` (72) switching `OneStudent.tsx` (803) and `Batch.tsx` (685) with `BatchWho`, `BatchCheck`, `BatchResult`, `FeeChecklist` (366), `PeriodControl`; `generate-dto.ts`, `compute.ts`, `catalog.ts` | Two modes for one job; 21 fees in a flat list with test fees, and "Tick all due" ticks them; Admission Fee on 5 open invoices shown as one "Already billed" line; an existing Second Term draft not mentioned; the batch check sits under 24 fees; period is free text, so the duplicate guard can be passed |
| Payments (`/payments`) | `routes/billing/payments/index.tsx` (877): `StatBand`, `TanstackDataTable`, `FilterSelect`, bulk void, refund, send, PDF drawers; `useSchoolPayments`, `usePaymentsSummary` | No title, no month or day view; "367 payments, after refunds" beside "292 payments"; status off-screen at 1440; three possible double payments not flagged |
| Record payment (`/payments/record`) | `record.tsx` (779) with `type PaymentMode = 'single' \| 'family'`; `OwedSummaryBand`, `OwedTable` (402), `PayerStrip`, `PaymentPanel` (302); `payment-allocation.ts` | Two modes again; amount prefilled with everything owed (one click records a lakh); arrow keys don't pick a search result; owed table scrolls sideways; a child with no family dead-ends; 20 of 21 invoices pre-ticked with no reason (the 20 cap); a one-invoice family payment refused after Record; fee names dropped |

**What to keep and reuse**: `payment-allocation.ts`, `generate-dto.ts` and `compute.ts` (moved under `lib/finance`, with their tests); the finance hooks in `packages/finance-services` (`usePayments.ts`, `useBillingResolution.ts`, the infinite-list hooks and the `paymentKeys` factory with its invalidation); `financeErrorMessage` and `keepsIdempotencyKey`; `amountInWords`; `@edforge/ui` `Tabs`, `Select`, `DateInput`/`BsDatePicker`, `SchoolDate`, `SelectionContextBar`, `PdfAction`, `Avatar` and `avatarUrl`; the `payments` i18n namespace (en and ne).

**Facts that shape the build**

- The Wave 1 page kit (`PulseBand`, `PulseSection`, `StackBar`, `Flag`, `YearChip`) lives in `apps/academics/src/components/school/` and cannot be imported by the finance remote. It depends only on `cn`, so it lifts cleanly into `@edforge/ui`.
- `backendPending` lives in `apps/academics/src/lib/backend-pending.ts`. Finance has only `notifyComingSoon` (`components/shared/coming-soon.ts`) for its unbuilt drawers.
- Theme switching is the `.dark` class on `<html>` (`apps/shell/src/stores/theme.store.ts`), not `data-theme`; crayons are Tailwind aliases (`bg-crayon-gold-soft`, `text-area-finance`) from `packages/theme/src/base.css`.
- `useCurrency().format` prints "NPR 1,50,000.00": the design needs no decimals unless there are paisa. `formatDateDual` puts AD first with "(BS: …)".
- There is no feature-flag mechanism for UI rollout; Wave 1 replaced pages in place behind the epic PR, and this plan does the same.
- 91 finance unit test files and 17 Playwright finance specs (`e2e/tests/finance/`) exist; the specs for generate, record payment and the reminder drawer will need updating.
- The Wave 1 handoff (`docs/design/wave-1/`) is not on main yet: it is still PR 573.

## Architecture

The screens hold layout only: every number comes from `lib/finance`, every visual block from the shared kit, and every server call from the hooks that exist today.

```text
packages/ui/src/components/page-kit/      PulseBand, PulseSection, StackBar, Flag, YearChip, MonthStrip,
                                          PillSelect, SearchPill, QuickLookPanel, createBackendPending
packages/finance-services/src/hooks/      useYearInvoices, useSchoolPaymentHistory, useGradingPeriods,
                                          useSchoolFamilies, useFamiliesMembers, useStudentsPayables
apps/finance/src/lib/finance/             calendar, invoices, payments, signals, periods, allocate,
                                          fees, bill, search (pure rules, unit tested)
apps/finance/src/components/billing/
  invoices-month/                         Invoices: band, toolbar, list, quick look, actions
  payments-month/                         Payments: band, day list, quick look, actions
  bill/                                   Bill students: who, calendar, fees, preview, dock, run
  take-payment/                           Take a payment: payer, owed list, money panel, paid
apps/finance/src/routes/billing/          thin routes: invoices/index, invoices/generate,
                                          payments/index, payments/record
```

The kit moves into `@edforge/ui` so Academics and Finance draw from one copy; Phase 2 and 3 pages reuse it rather than copying it. The rules are pure functions with tests, so the Finance overview later reads the same definitions and the screens can never disagree.

**Conventions for every ticket**

- Route files stay thin: read search params, call one data hook, render sections. Sections live in `components/billing/<screen>/`, one file per block, under 300 lines each.
- No number is computed inside a component; it comes from `lib/finance` or the server.
- Colours only through tokens and the Tailwind aliases (`bg-crayon-gold-soft`, `text-area-finance`); dark mode by the `.dark` class. No hex, no `text-white`, no native selects (the design-system ESLint rules).
- URL holds the view (month, filters, `sel`), so a link or a refresh lands on the same view.
- Every string in `packages/i18n/src/locales/{en,ne}/payments.json`, under one block per screen (`invoices`, `paymentsList`, `bill`, `takePayment`).
- Permissions as today: Issue, Cancel, Write off, Void and Refund render only for someone allowed (`usePermission('manage', 'billing')`, `useIsConcessionApprover`); a hidden action never shows disabled without a reason.
- Guards already tested stay tested: each rebuilt route ports its existing route tests (for Invoices, `index.settings-gate.test.tsx` (no currency flash before settings load), `index.cancel-guard.test.tsx` and the agreement-filter tests).

## Data sources, rules and definitions

Every number on the four screens has one definition, written once in `lib/finance/*.ts` as a pure function with unit tests, and used by pages and tests alike. Until the backend adds month summaries and list totals, the lists load the year's invoices and payments page by page and count in the browser, as Students did with the roster.

**Sources (all exist today)**

| Data | Endpoint | Used for |
| --- | --- | --- |
| Invoices of the year | `GET /finance/schools/:schoolId/invoices?academicYear=` with `cursor` until done | Month chart, band, chips, list, duplicate check, billed months |
| School totals | `GET …/dashboard/summary` (`invoicesByStatus`, `agingReport`, `overdue`, `paymentsByGateway`) | Late band and status counts until the per-month summary exists |
| Payments | `GET …/payments` (status, gateway, gradeLevel, search, cursor) and `GET …/payments/summary?from=&to=` | Payments band, day groups, drawer |
| What a student may be billed | `GET …/students/:studentId/billable-fees` | Fee groups for one student |
| What many students would be billed | `GET …/invoices/bulk-preview?detail=lines` | Per-fee reach, per-grade totals, skips |
| The bill before it is made | `POST …/invoices/preview` | Paper preview, blockers and notices |
| Make bills | `POST …/invoices` (one) and `POST …/invoices/bulk-generate` (many), then `POST …/invoices/:id/issue` or `bulk-issue` | Issue and Save as drafts |
| Family owed | `GET …/families/:familyId/open-invoices` and `/summary` | Take a payment for a family |
| Record money | `POST …/payments/manual` | Record, with `idempotencyKey` |
| Student account | route `/finance/accounts/$studentId` (`?studentName=`, `?tab=invoices`) | Every account link |

**Rules**

| Rule | Definition |
| --- | --- |
| Calendar and currency | From WorkspaceSettings, never hard-coded: months follow `settings.calendarSystem` (BS months for `bikram_sambat`, Gregorian otherwise) and money follows `settings.currency` through `useCurrency`. NPR with lakh grouping and BS dates are the PABSON defaults, not rules. A GENERIC tenant test covers both. |
| School today | The school's calendar day in its own time zone, from `useSchoolToday`, never the browser's or UTC date. |
| Month of an invoice | Calendar month of `dueDate` (Due view) or `issuedDate` (Issued view), BS through `gregorianToBs` from `@aibrains/shared-types`. Never a second converter. |
| Due in the month | Sum of `grandTotal` over invoices with status issued, partially paid, overdue or paid, due in that month. Drafts are counted apart; cancelled and written off are left out. Collected on it = their `amountPaid`; credited = their `amountCredited`; still owed = their `amountDue` (`grandTotal − amountPaid − amountCredited`, never below 0). |
| Late | Status issued, partially paid or overdue, AND `dueDate` before school today, AND `amountDue` > 0. Aged by days past `dueDate` into 1–30, 31–60, 61–90 and 90+. A toggle, never a status chip. Never read `isOverdue`: it also flags drafts and uses the UTC date (`invoice.mapper.ts`). Reconcile against dashboard `overdue` (stored overdue plus past-due partially paid), never `invoicesByStatus.overdue`. |
| Status chips | Drafts, Open (issued, partially paid, overdue), Paid, Written off; All is their sum. Cancelled invoices are left out of the list and the chips, and stay reachable from the student account. |
| Still owed | `amountDue`; a draft shows "not issued". |
| Same fee, same term, twice | The same fee on two or more non-cancelled invoices of one student with the same billing-period key. Shown as "may be"; cancelling stays a person's choice, with a reason, by permission. |
| Looks like a test record | Shared with Students: name or fee name matches test, probe, smoke, demo, sample or the known import patterns. The school can clear it per record. |
| Month of a payment | Calendar month of `paidAt`, or `createdAt` when `paidAt` is empty (as the summary does), in the school's time zone. |
| Kept after refunds | Payment amount minus refunds with status completed. Voided = payment status cancelled with `metadata.voidedAt`; voided payments are left out of every total. |
| Cash in the drawer today | Cash received today minus completed cash refunds today. |
| Same payment twice | Same invoice, same amount, within 15 minutes, neither voided. |
| Paying | Oldest due first (due date, then invoice number). Duplicate fees are left out by default and can be put back. The amount sent is the sum applied, never the cash handed over: cash over the owed amount is change to give back, shown only; bank transfer or cheque cannot over-pay. |
| Which request | Count entries, opening balances included. One invoice and nothing else: the `invoiceId` shape. 2–20 entries: `applications`. More than 20: chunks of up to 20 in order, and a chunk of one invoice uses `invoiceId`. One receipt per request. |
| Record once | One `idempotencyKey` per request (per chunk), created when the person presses Record and kept on every retry of that request. |
| Invoice label | Generated, never typed: "Mangsir 2083", "Second Term 2083", "Year 2083" (Gregorian names for a Gregorian school). Sent as `billingPeriod`, so the server's per-fee, per-period duplicate guard always compares like with like. |
| Billing calendar | Terms are the academic year's grading periods with `periodType` term (`GET /schools/:s/academic-years/:yearId/grading-periods`). The year chip's `yearId` maps to the invoices' `academicYear` string by the year's name. A school with no terms set gets months and the year only. A month is billed for a selection when every student in it has a non-cancelled invoice with that month's label. |
| Fee groups | A join of the server's answer with the fee catalogue (`useFeeStructures`, for `frequency`): one student from `billable-fees` (`applies`, `notApplicableReason`, `billed`, `autoAppliedAtEnrollment`, `agreementCovered`); many students from `bulk-preview?detail=lines`, counting students per fee from their lines (reach = students whose lines carry it; "have it" = status duplicate or `billed`). Groups: due for the period (frequency matches the period, applies, not billed), once a year or once ever not billed yet (annual or one time), billed with another cycle, already billed, doesn't apply, covered by an agreement. Students with status `unavailable` are listed apart and left out of totals. |
| Money | One formatter per tenant currency: no decimals unless there are paisa (`formatWhole`). One format per screen. |
| Dates | For BS schools, BS first with AD beneath or beside; Gregorian schools see one date. |

## Frontend tickets

Eleven tickets, one PR each, stacked into a Wave 2 epic branch `design/wave-2-finance` cut from `main` (PR into `main`, the one preview that shows everything). Foundations first (D0, F0a, F0b), then one screen at a time, each in two halves, then cleanup. Every ticket ships en and ne text, unit tests for its rules, and passes the gates in Testing; every unbuilt endpoint goes through `backendPending`.

F4 and F5, and F6 and F7, are each checked on their own preview but merge into the epic as a pair: half a Bill students page cannot bill, and half a Take a payment page cannot record.

### D0 — Design handoff in the repo

- Merge PR 573 (Wave 1 handoff) first, or rebase on it, so `docs/design/wave-1/` is on main.
- Export the approved Finance canvas to static HTML in `docs/design/wave-2/finance/` (seven boards, notes, review log) and add this plan as `specs/finance-four-screens-implementation-plan.md`.
- **Done when:** the boards open from `index.html` with no claude.ai link, in both themes.

### F0a — Shared page kit in `@edforge/ui`

Move what both apps need into `packages/ui/src/components/page-kit/`, delete the academics copies in the same PR, and point academics at the package. No visual change to Academics.

| Component | From | Props (sketch) |
| --- | --- | --- |
| `PulseBand`, `PulseSection`, `StackBar`, `Flag` | `apps/academics/.../school/Pulse.tsx` | as today; page actions go in `PulseBand`'s existing `head` slot; `Flag` links through the router, never a raw `<a>` |
| `YearChip` | `.../school/YearChip.tsx` | as today |
| `MonthStrip` (new) | the canvas month chart | `months: {key, label, series: {tone, value}[], caption, sub, state: 'past' \| 'now' \| 'later'}[]`, `value`, `onChange`, `allYear?` — a radiogroup with arrow keys |
| `PillSelect` (new) | the canvas filter pills | `label`, `value`, `options`, `onChange`, `tone?` — wraps `Select`, pill shape, sized to its value |
| `SearchPill` (new) | the canvas search | `Input` in pill shape |
| `SelectionBar` | `SelectionContextBar` restyled | a new floating variant (polite announcement, actions slot); existing callers in academics, people and the shell are unchanged |
| `QuickLookPanel` (new) | the `Block` and `Line` helpers duplicated in the two academics quick looks | `title`, `status`, `onClose` (Esc, focus back to the row), sections |
| `PdfAction` restyle | existing | a new pdf tone: document icon with a PDF tag, deep-red fill on hover and focus, icon-only and dark-bar variants; existing callers unchanged until their page is redesigned |
| `createBackendPending<E>()` (new) | `apps/academics/src/lib/backend-pending.ts` | each app keeps its own `PendingEndpoint` union; one toast per feature; `grep backendPending(` still finds every stub |

- `useCurrency` in `packages/types` gains `formatWhole`: no decimals unless there are paisa (one definition for both apps).
- Design-system gallery entries and READMEs for each new component; component tests (keyboard, focus return, both themes).
- **Done when:** academics builds and its tests pass on the moved components, with the old files deleted; finance can import the kit.
- `YearChip` takes its labels as props (today it reads the academics i18n namespace).
- `sonner` becomes a peer dependency of `@edforge/ui` (it is already a Module Federation singleton) for `createBackendPending`.
- `@edforge/ui` and `@edforge/types` are eager singletons served by the shell (`packages/config/src/mf-shared.ts`), so the shell and every remote are rebuilt and deployed together; the preview check confirms the shell serves the new exports.

### F0b — Finance rules and data

- `apps/finance/src/lib/finance/`: `months.ts` (BS month of a date, month keys, year span), `invoices.ts` (band numbers, chip counts, late ageing, still owed), `payments.ts` (day groups, drawer, refunds), `signals.ts` (same fee twice, same payment twice, test records), `allocate.ts` (moved `payment-allocation.ts`: oldest first, change, over-payment), `receipts.ts` (receipt plan for 1, 2–20, over 20), `periods.ts` (invoice labels, billing calendar from the year's terms, billed months), `fees.ts` (fee groups from `billable-fees` and `bulk-preview`), `dto.ts` (moved `generate-dto.ts` and `compute.ts`), `format.ts` (money via `formatWhole`, BS-first dates via `SchoolDate`).
- `useFinanceYear(schoolId, year)`: loads the year's invoices and payments page by page with the existing infinite hooks, exposes progress, and caches under `paymentKeys` so existing mutations keep invalidating it.
- URL state with `validateSearch`: `invoices-search.ts` (`month`, `by: due \| issued`, `status`, `late`, `grade`, `term`, `sort`, `group`, `flag`, `sel`), `payments-search.ts` (`month`, `method`, `grade`, `by`, `flag`, `sel`), `bill-search.ts` (`who`, `period`, `studentId`, `studentName` for links that exist today), `pay-search.ts` (`studentId`, `familyId`, `invoiceId`, `amount`).
- Finance `backendPending` endpoints: B1–B10, plus Undo after cancelling, Month report and Count and close the day. `notifyComingSoon` callers on the four screens move to it; the receipt and accounts pages keep theirs until their own phase.
- **Done when:** no UI change; every rule has tests (month edges, 1/2/20/21 invoices, change, over-payment, labels); the build passes.
- New in `packages/finance-services`, with route-shape guard tests: `getGradingPeriods(schoolId, yearId)` (`GET /schools/:s/academic-years/:yearId/grading-periods`) and `listFamilies(schoolId)` (`GET /academics/schools/:s/families`), today only in academics. Confirm a finance-only role may read both before F4.
- `useFinanceYear` loads invoices by `academicYear` and, until B3, the school's whole payment history (the list has no date filter). Pages of 200; a failed page shows a partial state with Retry, never a silent short count. Invoices stay under `paymentKeys.invoices(schoolId)` so existing mutations still refresh them; after Issue, Cancel or Record, the touched records are updated in place (`setQueryData`) and the full reload runs once, in the background.
- The invoices search schema keeps `agreementChainId`, `agreementTitle` and `status`, which the agreements pages and batch results already link with.
- New i18n blocks `invoicesMonth`, `paymentsMonth`, `bill`, `takePayment` in `payments.json` (en and ne); the old blocks go in F8.

### F1 — Invoices: band, filters and list

- `routes/billing/invoices/index.tsx` rebuilt: `PulseBand` with year chip, Due | Issued, period line and the page actions (Export, Take a payment, Bill students); `MonthStrip` (falls due vs collected, % collected, All year); sections Due in the month, Late whole school (age bar, Show them), To do all year (drafts, same fee twice, test records, each a filter).
- Toolbar: `SearchPill`, `PillSelect` Month (tied to the strip), Grade, Term, Sort; Invoices | By student. Status chips that add up, Late toggle, colour key.
- List: invoice and period, student and grade, paid meter, still owed, BS due date with AD and days late, status word. Rows are keyboard reachable; By student groups rows.
- Removes `PageHeader`, `StatBand`, `AttentionCorner` and `TanstackDataTable` from this page.
- **Done when:** all 1,642 invoices load; band, chips and list agree with each other; Late agrees with dashboard `overdue`, never `invoicesByStatus.overdue`; Month report goes through `backendPending`; nothing overflows at 1440.

### F2 — Invoices: quick look and selection

- `QuickLookPanel` beside the list (`?sel=`): owed, paid meter, lines, what happened, the duplicate note with Cancel; actions Take a payment (prefilled), View account (`/finance/accounts/$studentId?studentName=`), PDF; Open the whole invoice.
- `SelectionBar`: total still owed, View account (one student) or Export rows, Download PDFs (existing bulk export), Issue drafts (existing `useBulkIssueInvoices`), Clear.
- The reminder drawer is removed from this page (no reminder feature).
- **Done when:** Esc closes the panel and returns focus; every action uses an existing endpoint or `backendPending`.

### F3 — Payments

- `routes/billing/payments/index.tsx` rebuilt on the same kit: band (cash, bank, cheque per month; drawer today; To check: same payment twice, part refunded, voided), `MonthStrip`, toolbar with Month, Grade, Recorded by, Sort; method chips.
- List grouped by day (Today, Yesterday, dates), tick boxes per row, per day and for all; amount with the method chip and refunds under it; status with the "same as" note.
- Quick look: amount in words, method, where the money went, Receipt PDF, Send to guardian (`backendPending` until it exists), Refund and Void (existing dialogs).
- Selection bar: Send to guardians (skips voided; waiting on B10), Download PDFs, Export rows, and "Void 0386, keep 0385" for a same-payment pair (existing void).
- **Done when:** counts agree with `payments/summary`; the drawer equals cash in minus completed cash refunds today; Void and Refund show only by permission, as today; Count and close the day goes through `backendPending`.

### F4 — Bill students: who, account and period

- One page at `/invoices/generate` (title Bill students), replacing the mode switch. `?mode=batch` is ignored; `studentId`/`studentName` prefill a token.
- Who field: tokens for students, families and grades over the loaded roster, families and grade counts; a student inside a picked grade counts once; Quick add.
- One student: account card (name, owes, late, last paid) with links to the account and its invoices tab; the existing-draft note; duplicate warning with Cancel the extra (existing cancel). Many: summary line and Their accounts roster.
- Billing calendar: Year band, the school's terms as bands (grading periods with `periodType` term, through `getGradingPeriods`), 12 BS months marked billed, now or to come; multi-month pick; generated invoice label.
- **Done when:** the label is never typed; a month already billed for everyone shows as billed.

### F5 — Bill students: fees, preview and issue

- Fee list from `useStudentBillableFees` (one) or `useBulkPreviewByGrade` with `detail=lines` (many): groups as in the rules, per-fee reach, Tick all, Find a fee, monthly fees × months, discounts for one student, One-off charge, test fees hidden in the blue note.
- Preview: the paper invoice (one) or the stack with per-grade totals (many), due-date chip, earlier-balance switch and warning.
- Dock: due presets, Save as drafts, Issue; confirm dialog for many; done state with what was made. Uses `useGenerateInvoice`, `useBulkGenerateInvoices` with `useAsyncBulkJob` over the sync threshold, `useIssueInvoicesInChunks`.
- **Done when:** a preview equals the bill (server preview, never recomputed); several months make one invoice per month; nothing is billed twice for a label.
- `bulk-preview?detail=lines` takes one `billingPeriod` and at most 500 students per call (`BULK_PREVIEW_DETAIL_LIMIT`): it is called in chunks of 500, once per picked month; students it could not price (`unavailable`) are listed apart, never counted (see #554).

### F6 — Take a payment: who and what is owed

- `/payments/record` without the mode switch: search with arrow keys and Enter; the payer header; brothers and sisters as chips from `useStudentFamily`; a child with no family stays a one-child payment.
- Owed table: oldest first, duplicates folded out per child, Only this; the summary ledger (to collect, paying now, left after, progress bar) and the duplicate alert with Review and cancel.
- **Done when:** the owed table never scrolls sideways at 1440; untick and Only this update the ledger.

### F7 — Take a payment: money in and record

- Money panel first in tab order: amount (empty, autofocus) with presets on one row, method pill switch, bank reference or cheque fields, received-on BS date, split by child, receipt plan line, paid-today warning.
- Record with `useRecordManualPayment`, shaped by the Which request rule: one invoice alone uses `invoiceId`; 2–20 entries (opening balances included) use `applications`; more go in chunks of up to 20, each with its own `idempotencyKey`, kept on retry. The amount sent is the sum applied, never the cash handed over. A failed chunk names what was recorded and what was not. Cash over shows change; other methods block.
- Paid state: every line, Print receipt, Send (`backendPending`), Take another.
- **Done when:** no error appears only after Record for a case the page could see; a retry never records twice.

### F8 — Cleanup and redirects

- Delete what was replaced: `OneStudent`, `Batch`, `BatchWho`, `BatchCheck`, `BatchResult`, `FeeChecklist`, `PeriodControl`, `OwedSummaryBand`, `PayerStrip`, `RecordPaymentStart`, the reminder drawer, the unused `notifyComingSoon`, and unused `payments` locale keys (en and ne together).
- Keep every old URL working (`/invoices/bulk-generate`, `?mode=batch`, `/payments/record?studentId=`).
- Update the Playwright finance specs for the new screens (generate, family payment, record payment, payments summary, reminder spec removed).
- **Done when:** no orphan files; finance and shell builds pass; the old links land on the new pages.
- Also deleted: `OwedTable` (402) and `PaymentPanel` (302), `BulkSendInvoiceReminderDrawer` with `useBulkSendInvoiceReminders`, and the generate helpers `selection.ts`, `fee-views.ts`, `labels.ts`, `GeneratedBanner`. Every deletion is checked with `git grep` for other callers first.
- Specs: remove `e2e/tests/invoices-bulk-send-reminder.spec.ts`; update the generate, family-payment and payments specs among the 17 in `e2e/tests/finance/` (`record-payment-drawer.spec.ts` covers the invoice-detail drawer and stays).
- Old links kept: `/invoices?status=&agreementChainId=&agreementTitle=`.

## Backend requests

Ten requests, none blocking: every ticket ships with a stopgap, and anything missing sits behind the `backendPending` toast, never inline text. I checked each gap against `shoaibrain/edforge` origin/main (e13840d4) on 2026-11-20; no open issue covers them yet. They are filed only with your go, one issue per contract, and routed through the backend team's coding session (its acknowledgement first, as for Wave 1).

| # | Request | Gap found on origin/main | Unblocks | Stopgap until then |
| --- | --- | --- | --- | --- |
| B1 | Finance summary by school-calendar month: billed, collected and counts by status, for due-in or issued-in; payments by method per month and per day, with completed refunds by method | `dashboard/summary` has `monthlyCollections` by AD month only | F1, F3 | Load and bucket in the browser |
| B2 | Invoice list: total, due-date and issued-date range, sort by days late and by amount owed, search by guardian name or phone | The list reads status, studentId, academicYear, gradeLevel, billingSource, agreementChainId, search, invoiceNumber; `invoiceFilterSchema` declares `dueDateFrom/To` but the list ignores them | F1 | Whole year in the browser |
| B3 | Payment list: paid-date range and a total | The list reads status, gateway, gradeLevel, search only (`summary` alone takes `from`/`to`) | F3 | The school's whole payment history in the browser (no year filter exists) |
| B4 | Signals: the same fee on two or more active invoices for one billing period; possible double payment; a test-record flag the school can clear | None exist | F1, F3, F5, F6 | Computed in the browser over what is loaded |
| B5 | Add fees to an existing draft for the same period, instead of making a second invoice | `updateInvoiceSchema` takes status, reason, notes, dueDate and discounts only | F5 | Show the existing draft and offer Open the draft; the page does not offer a fee already on it (a client check; the server guard is per fee per period) |
| B6 | Family payments: more than 20 entries in one call (split server-side) | `applications` is capped at 20 entries, opening balances included (`payment.schema.ts`) | F7 | Chunks of up to 20, each with its own idempotency key, with a clear partial-failure message |
| B7 | Billing periods: a structured period (month, term or year, with the year and the month or term id); a per-term fee frequency tied to the school's terms; a quantity per line for several months on one invoice | `billingPeriod` is free text; frequency is one\_time, monthly, quarterly, annual; every line is quantity 1 | F4, F5 | Generated labels; one invoice per month; quarterly read as per-term |
| B8 | One "Who" search: students, families, guardians and grades in one call | Separate endpoints; guardian search is [#1207](https://github.com/shoaibrain/edforge/issues/1207) | F4, F6 | Search the loaded roster and families in the browser |
| B9 | Student accounts list filtered by grade and by family | The list filters by studentId, hasOutstandingBalance and search only | F4 | Link to the unfiltered list for grades and families |
| B10 | Send to guardians: an invoice, a receipt or a statement through the parent app and the guardian's chosen channel, one or many | No send endpoint exists (no reminder, receipt or statement send) | F2, F3, F7 | The button shows the waiting-on-backend toast |

Riders per route belong to the student record and are part of [#1260](https://github.com/shoaibrain/edforge/issues/1260) (transport); until then transport fees can't be billed to many students at once, as drawn. `idempotencyKey` already exists on manual payments, so it is used, not requested.

Board items with no endpoint, kept behind `backendPending` rather than dropped: Undo after cancelling duplicates (no un-cancel exists), Month report and Count and close the day (no report or day-close endpoint). "Cancel the 4 extra" on issued invoices is four `PATCH …/invoices/:id` cancels, each with a required reason and only for someone with the approver permission (`bulk-cancel-drafts` covers drafts only).

## Testing, gates and the Vercel preview checks

A ticket is done when its gates pass locally, its preview matches the board in both themes, and the owner has signed in and seen it with live data.

**Tests written with each ticket**

- Unit tests (vitest) for every rule in `lib/finance/*`: BS month bucketing at month edges (Chaitra 30, 2083 = Apr 14, 2027), late ageing, chip sums, duplicate detection, double payment, allocation, change and over-payment, request shapes (one invoice; 20 invoices plus an opening balance; 21 invoices), change never sent as payment, a GENERIC tenant (Gregorian months, another currency), invoice labels, billed months, money format.
- Component tests for each screen: empty, loading, error, long names, a draft, a written-off row, a voided payment, keyboard paths (one tab stop per grid, Enter opens the quick look, Esc closes it and returns focus).
- Route-shape guard tests that pin every finance service URL, as the repo already does for other services.
- en and ne strings for every key; the parity test fails on a missing one.

**Gates per PR** (CI does not run, so locally): `pnpm typecheck`, `pnpm lint` (including the design-system rules), `pnpm lint:test-collection`, `pnpm exec vitest run`, and `pnpm --filter @edforge/finance build` plus the shell build, which catch Module Federation breaks that typecheck misses. No full-fleet e2e locally.

**On the Vercel preview**

1. Every ticket PR gets its own preview; the epic PR's preview shows everything merged so far.
2. The owner signs in to the test tenant (Scoggins). The check is read-first: walk the board's states, compare numbers with the API (band totals against `dashboard/summary`, counts against the list), switch Daylight and Dusk, check 1440 px for overflow.
3. Writes are tested only on the test tenant and only with the owner's go for that run: Bill one student as a draft, Issue it, Take a payment in cash, then void the payment and cancel the invoice, and record what was made in the PR.
4. Fixes from the preview go in a follow-up commit on the same ticket, before merge.
5. After the epic merges to main, a signed-in production smoke of the four screens and the old-route redirects.

## After these four screens

The same language then covers the rest of Finance, then the rest of the platform, one module at a time, each through the Wave 1 loop: walk it live, draw it on a canvas with real data, owner approval, plan, backend requests, tickets, preview checks. Nothing is built before its canvas is approved.

**Phase 2: the rest of Finance** (in this order, because each page links to the next)

1. **Student accounts**, list and one student's account. Every new screen already links here. Reuses the band, the list, the quick look and the red PDF button for statements.
2. **Invoice detail and Receipt**. The quick looks become their full pages: the same blocks, plus history, adjustments and provenance.
3. **Fee structures**. The fee catalogue redrawn with the compact fee list, the frequency and terms model from the billing calendar, and test-fee clean-up.
4. **Finance overview**. One Pulse band for the money year, built from the same `lib/finance` rules, so the overview and the lists can never disagree.
5. **Agreements**: list, detail and create, the create page on `GuidedFormLayout`.
6. **Payment gateways**, a settings page.

**Phase 3: the rest of the platform**, from the Wave 1 handoff's list of pages not redesigned yet: People (staff list, detail, new staff), the remaining Academics pages (overview, calendar, exams, report card, teachers, the student profile), Analytics, the shell (Home, onboarding, Settings), and the parent and student portals. Mobile layouts get their own sprint after that.

**How the code keeps up**: a component moves into `@edforge/ui` the moment a second app needs it, with its tests, a gallery entry in the design-system docs, and the old local copy deleted in the same PR. The design-system components still missing (DataTable, Modal, Drawer, PageHeader, BsDatePicker restyle) are built when the first page needs them, not ahead of time.

## Risks and open questions

The main risk is loading a whole year of invoices and payments in the browser until B1–B3 land: fine at 1,642 invoices and a few hundred payments, and worth a check above about 10,000. Payments have no date filter, so until B3 the whole payment history loads.

**Risks**

| Risk | What we do |
| --- | --- |
| Year size in the browser | Pages of 200 with a progress line; the band shows once loaded, the list renders from the first page. Revisit when a school passes about 10,000 invoices, or when B1–B3 ship. |
| Moving the page kit breaks Academics | F0a moves the files with their tests, changes imports in one PR, and runs the academics and shell builds; no visual change is allowed in that ticket. |
| Live data on previews | Previews read the real test tenant. Writes only with the owner's go per run, voided or cancelled after, and listed in the PR. |
| Duplicate and double-payment signals are guesses | Shown as "may be"; they never block a list. Only Take a payment leaves duplicates out by default, and a person can put them back. |
| Terms differ per school | The calendar reads terms from the academic year. A school with no terms set gets months and the year only. |
| Several months as several invoices | Until B7 adds line quantity, picking Mangsir and Poush makes two invoices per student; the dock says so before Issue. |
| Over 20 invoices in one family payment | Two calls until B6; if the second fails, the page names what was recorded and what was not, and the idempotency key prevents a double record on retry. |
| Wrong-file edits in a dense app | Each ticket traces route to page to component before editing (house rule) and keeps the `./FinanceModule` expose working. |
| Playwright specs drift | F8 updates the finance specs; until then they are expected to fail on the replaced screens and are listed in each PR. |
| A stale shell serves old shared code | @edforge/ui and @edforge/types are eager singletons from the shell, so a remote built against new exports breaks on an old shell. The shell and all remotes deploy together; each preview checks the new exports load. |
| A non-PABSON school | Calendar and currency come from WorkspaceSettings; a GENERIC tenant test runs in F0b, and the preview checks one Gregorian school if one exists. |
| Every save reloads the year | Mutations invalidate the whole invoice cache today. Touched records are updated in place first, and the background reload runs once per action. |
| Money sent wrong | The amount sent is always the sum applied; change is display only; chunks carry their own keys. Unit tests cover 20 invoices plus an opening balance and 21 invoices before F7 merges. |

**Open questions for the owner**

- [ ] Who builds: the cloud agents from a handoff brief, or this session ticket by ticket?
- [ ] File B1–B9 now (after the backend team's acknowledgement), or after F1 confirms the shapes?
- [ ] Which test writes may run on the Scoggins preview: a draft invoice, an issued invoice, a cash payment (each voided or cancelled after)?
- [ ] Clean up the live duplicates found (Admission Fee 4–5 times per child, transport twice, three possible double payments) before or after launch?
- [ ] Should Take a payment default to cash, or to the method the family used last?
- [ ] Is "Year 2083" billing (the whole year upfront) offered to every school, or only where terms are set?
