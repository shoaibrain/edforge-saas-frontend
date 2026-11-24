# Finance Overview and Fee structures: implementation plan

2026-11-22 · approved by the owner with the canvas

> Summary of the plan document at approval. The full plan (rules carried over, verification steps, risks) lives in the Claude Docs document "Finance Overview and Fee structures: implementation plan"; this file keeps what a reader of the code needs: what each ticket built, where each figure comes from, and which backend issue replaces which browser computation.

## Tickets and PRs (frontend)

| Ticket | What | PR |
| --- | --- | --- |
| (bug) | Fee edit sent PUT; the gateway routes PATCH only. Edit also dropped auto-apply and pro-rate | #598 |
| Epic | `design/wave-3-overview-fees` | #599 |
| H0 | `lib/finance/overview.ts`, `lib/finance/fee-catalog.ts`, URL state | #600 |
| H4 | Fee structures: band, grouped list, quick look, retire / retire copies / delete / bring back, versions call | #601 |
| H5 | Price sheet and printable fee schedule | #602 |
| H6 | New fee and Edit fee as pages | #603 |
| H7 | Change price (version 2 from the next bills) | #604 |
| H1–H3 | Overview: band on the school year, Needs you, late by grade, by fee, Coming due, Today at the counter, Latest, Agreements | #605 |
| H8 | Clean-up (old Overview and fee modal deleted, unused text removed, e2e replaced) and these docs | #606 |

## One meaning per figure

| Figure | Definition | Computed from |
| --- | --- | --- |
| Money in | Payments received in the period by payment day (school time zone), voided out, refunds netted; by method | `useSchoolPaymentHistory` + `totalsByMonth` (as Payments); today: `counterDay` |
| Billed, share paid | Invoices issued in the period (not draft, not cancelled), after discounts; Σ amountPaid ÷ Σ grandTotal over those invoices | `useYearInvoices` + `figuresByMonth(…, 'issued')` (as Invoices) |
| Owed now, by age, previous dues | Student account balances; open invoices aged in the school's time zone | `buildAccountRows` / `buildAccountsView` (as Student accounts) |
| A year at school | Fees in use every child of the grade pays: monthly × 12, quarterly × 4, annual, tax included | `costByGrade` |
| Billed / paid per fee | Invoice lines by version family; paid share = the invoice's (estimate) | `usageByFamily`, `byFeeGroup` |

Money received is never divided by money billed.

## Backend asks (shoaibrain/edforge)

None is needed for launch; until each lands the figure is computed in the browser, stubbed (`backendPending`) or hidden.

| Ask | Issue | Until it lands |
| --- | --- | --- |
| O1 money in by payment date on the dashboard | #1500 | browser |
| O2 dashboard by BS month / academic year, billed vs paid-on-bills, methods, discounts | #1501 | browser |
| O3 owed by age from balances, by grade, advances | #1502 | browser |
| O5 not billed this period | #1503 | browser estimate, labelled |
| O6 cashier drawer close | #1504 | stub |
| O7 cheque cleared / bounced | #1505 | hidden; "not cleared yet" label |
| O8 open money by due date | #1506 | browser |
| O9 names for payment `createdBy` | #1507 | "Staff member n" |
| O10 possible double billing | #1508 | browser (`repeatsOf`) |
| O11 agreements arrears and below standard | #1509 | browser from the list |
| O12 payment forecast (likely on time) | #1510 | hidden |
| F2 usage per fee | #1511 | browser estimate |
| F3 price from a later month | #1512 | next bills only; later months stubbed |
| F4 copy a year | #1513 | not offered |
| F5 refuse delete on a billed fee | #1514 | Delete offered only on never-billed fees |
| F6 termly frequency | #1515 | not offered; quarterly noted |
| F7 opt-in fees | #1516 | tag from fee type |
| F8 cleanup report | #1517 | browser |
| F9 apply dueDateRule | #1518 | not offered |
| F10 fee schedule PDF | #1519 | browser print |

## Owner decisions (working answers)

D1 anyone with billing:edit may change a price (said on the page). D2 no late fines. D3 paid ahead as a footnote. D4 fee schedule as a browser print. D5 "from the next bills" only while nothing of the fee is billed for that month or later. D6 the Overview loads the year in the browser, like Invoices and Payments.
