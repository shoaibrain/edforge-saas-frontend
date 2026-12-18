# Finance route trace

Where each approved Finance review screen renders today, traced from the URL
(frontend CLAUDE.md, "The route→component trace"). Use it before editing a
Finance screen: the file a name suggests is not evidence it renders.

Shell mount: `apps/shell/src/router.tsx` `financeRoute` (`/finance/$`) lazy-loads
the module; `apps/finance/src/router.tsx` (basepath `/finance`) wraps every page
in `FinanceLayout`. Parent pages live in the shell under `parentPortalRoute`.
Paths below are under `apps/finance/src/` unless they start with `apps/`.

Contract: backend `server/lib/tenant-api-prod.json` at `a1474ca` (#2200);
schemas from `@aibrains/shared-types` (uat pins ~0.126.0, which has every Finance type through batch 4, the school-currency change and cheque clearance). Every client URL in
`packages/finance-services` is in that contract.

| Review screen | Task | Design route | Router → page | Renders (desktop / phone) | Main reads (finance-services hooks) |
| --- | --- | --- | --- | --- | --- |
| finance-overview-home | F-3 | /finance | `indexRoute` → `routes/overview.tsx` `Overview` | `OverviewBand`, `TodayPanel`, `FinanceLinks`, `OverviewCharts`, `DailyCollectionsChart` / same file, `isPhone` branch in `MobilePageFrame` | `useFinanceOverview` → `useDashboardSummary`, `usePaymentsSummary`, `useSchoolPaymentHistory` |
| finance-counter-take-payment | F-5, F-5b | /finance/payments/record | `recordPaymentRoute` → `routes/billing/payments/record.tsx` | `components/billing/take-payment/TakePaymentPage` / `PhoneCounter` | `useTakePayment` → `useStudentsPayables`, `useStudentFamily`, `useSchoolFamilies`, `usePayerPayments`, `usePaymentsSummary`, `useRecordManualPayment` |
| finance-billing-invoices | F-4a | /finance/invoices | `invoicesRoute` → `routes/billing/invoices/index.tsx` | `DesktopInvoices` (same file): `InvoicesBand`, `InvoicesList`, `InvoiceQuickLook`, `DraftsTray` / `routes/billing/invoices/phone/PhoneInvoices` | `useInvoicesInfinite`, `useInvoiceTotals`, `useDashboardSummary`, `useFeeStructures` |
| finance-billing-invoice | F-6 | /finance/invoices/:id | `invoiceDetailRoute` → `routes/billing/invoices/$invoiceId.tsx` | same file, one layout; dialogs `ApplyCreditNoteDialog`, `AgreementCoversDraftDialog` | `useInvoice`, `useInvoicePayments` |
| finance-billing-bill-students | F-8 | /finance/invoices/generate | `generateInvoicesRoute` → `routes/billing/invoices/generate.tsx` | `components/billing/bill/BillStudentsPage` (both) | `useBillPage` (bulk-preview, preview, bulk-generate, bulk-issue), `useDashboardSummary` |
| finance-payments-payments | F-4b | /finance/payments | `paymentsRoute` → `routes/billing/payments/index.tsx` | `DesktopPayments` (same file): `PaymentsBand`, `PaymentsList`, `PaymentQuickLook`, `CloseDrawerDialog` / `routes/billing/payments/phone/PhonePayments` | `useSchoolPaymentHistory`, `usePaymentsSummary`, `useCloseDrawer` |
| finance-payments-receipt | F-6 | /finance/payments/:id/receipt | `receiptRoute` → `routes/billing/payments/receipt.tsx` | same file / `components/billing/receipt-detail/PhoneReceipt` (from the `isPhone` branch) | `usePayment`, `usePaymentReceipt`, `useInvoice` |
| finance-payments-refund | F-6 | sheet on the receipt | `receipt.tsx` renders `components/billing/payments/RefundPaymentDialog` | dialog on both | `usePayment`, `useCreateRefund` (`POST .../refunds`), `useVoidPayment` |
| pending-cheques-cheques | gap 9 | /finance/payments/cheques (behind `finCheques`) | `chequesRoute` → `routes/billing/payments/cheques.tsx` | same file on both; `MobilePageFrame` pushed with back to Payments; rows `components/billing/cheques/ChequeRow` (12+ cheques: `BigChequeList`), sheet `BounceSheet` | `useChequePayments` (drains `GET .../payments?gateway=cheque`), `useSetChequeClearance` (bounce), save queue kind `PaymentClearance` (clear, registered in `FinanceLayout`) |
| finance-accounts-accounts | F-4c | /finance/accounts | `accountsRoute` → `routes/billing/accounts/index.tsx` | `DesktopStudentAccounts` (same file): `AccountsBand`, `AccountsList`, `AccountFamiliesList`, `AccountQuickLook`, `RemindDialog`, `PromiseDialog` / `components/billing/accounts-list/PhoneAccounts` | `useStudentAccountsInfinite`, `useStudentAccountSummary`, `useAccountFamilies`, `useCreateCollectionNote` |
| finance-accounts-statement | F-6 | /finance/accounts/:studentId | `studentAccountRoute` → `routes/billing/accounts/$studentId.tsx` | `AccountBand`, `AccountRepeats`, `FollowUpHistory`, `PreviousDuesDialog` / `components/billing/student-account/PhoneAccount` | `useStudentAccounts`, `useStudentInvoiceHistory`, `useFamilySummary`, `useStudent` |
| finance-accounts-payment-plan | F-7 | /finance/agreements/create (list at /finance/agreements) | `createAgreementRoute` → `routes/billing/agreements/create.tsx` | wizard: `agreement-new/NewAgreementSections`, `NewAgreementSide` (both). F-7 replaces it with one form | `useNewAgreement` → `useCreateAgreement`, `useActivateAgreement`, `useFeeStructures`, `useGradingPeriods` |
| finance-accounts-credit-note | F-6 | reached from statement and receipt | `/credit-notes/new` → `routes/billing/credit-notes/new.tsx` | `components/billing/credit-notes/CreditNoteFormPage` (both); entry link in `student-account/AccountCreditNotes` | `useCreateCreditNote` |
| finance-setup-fees | F-9 | /finance/configuration/* | `/configuration/fee-structures` → `routes/configuration/fee-structures.tsx` (discounts: `discount-rules.tsx`, ways to pay: `payment-gateways.tsx`) | `fees-page/FeesBand`, `FeesList`, `FeeQuickLook`, `FeesSheet` (both) | `useFeeStructures`, `useFeeStructureUsage` |
| finance-reports-collections | F-10 | /finance/reports | none yet: F-10 adds the route | `OverviewCharts` `MonthlyCollectionsChart` moves here from Overview | monthly collections from `useSchoolPaymentHistory`; per-class figures are backend gap D |
| finance-parent-fees | F-11 | /portal/fees | shell `parentPortalFeesRoute` (`/parent-portal/fees`) → `apps/shell/src/pages/parent-portal/FeePaymentPage.tsx` | `FeeStatStrip`, `YearProgressTrack`, `InvoiceLedger`, `PaymentHistory`, `CategoryBreakdown`, `components/payments/InvoiceDetail` | shell `useAllStudentInvoices` |
| finance-parent-pay | F-11 | from parent fees | none: online pay is off in V1 (FIN-9.8); waits on backend #1937, #1943 | the card says "Pay at the school office" | `POST .../payments/initiate`, `GET /finance/payments/verify/{sessionId}` when it ships |

## Things to know before building

- Six screens branch on `useIsPhone()` inside the route file and render a
  different component on a phone (Invoices, Payments, Accounts, Receipt,
  Statement, counter). Change both, or the phone keeps the old screen.
- The design names the parent route `/portal/fees`; the shell serves
  `/parent-portal/fees`. F-11 keeps the existing path unless the shell plan
  renames the portal.
- Credit notes and repeats leave the navigation (plan F-2) but keep their
  routes, because statement, receipt and invoice link to them.
- Reports has no route. F-10 adds `/finance/reports` to `router.tsx` and the
  sidebar sub-place; for an accountant on a phone it is a pushed page.
- Each design state has an MSW scenario named `<screen id>:<state>` in
  `test-utils/scenarios/finance.ts`, built from the review's sample school in
  `test-utils/fixtures/finance-review.ts`.

## Backend gaps the screens meet (plan "API gaps")

A bulk reminder, B expected at the counter today, C plan approval and the
two-person request dates, D per-class collection, E online fee payment. The
scenarios derive B from promises and plan parts due today, and serve nothing
for A; C's `proposedDate`/`approvedDate` are not in the 0.126.0 schemas yet.

Routes with an id in `scripts/design-parity/map.json` use the review world's
first invoice, payment and student from `finance-review.ts`. Reports
(`/finance/reports`) does not exist until F-10. Parent pay starts from the
fees page.
