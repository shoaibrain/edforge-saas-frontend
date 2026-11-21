# Agreements and Student accounts: implementation plan

2026-11-21 · design approved on the canvas

> Exported from the plan document at approval (revision 10). Production is the source of truth for behaviour; where the shipped pages differ, the PRs (G0–G8, frontend #586–#594) say why.

## Scope, approval and links

The owner approved the canvas [Finance · Agreements and Student accounts](https://claude.ai/artifact/UMvnacs3cuwmZLGS2piDdU) on 21 Nov 2026, after one comment round (ending an agreement settles first). This plan builds those seven boards into the frontend and asks the backend for what the boards show that the server can't give yet. It continues the Wave 2 Finance work: Invoices, Payments, Bill students and Take a payment shipped in frontend PR #582 (merged to main).

| Board | Replaces (live route) | Today's component | Ticket |
| --- | --- | --- | --- |
| [Agreements](https://claude.ai/artifact/UMvnacs3cuwmZLGS2piDdU#artboard-Main) | /finance/agreements | routes/billing/agreements/index.tsx (StatBand + TanstackDataTable) | G1 |
| [One agreement](https://claude.ai/artifact/UMvnacs3cuwmZLGS2piDdU#artboard-AgreementPage) | /finance/agreements/:agreementId | routes/billing/agreements/$agreementId.tsx + agreement-detail/ | G2 |
| [End agreement](https://claude.ai/artifact/UMvnacs3cuwmZLGS2piDdU#artboard-AgreementCancel) | the Cancel agreement… dialog on that page | the cancel dialog written inline in $agreementId.tsx | G3 |
| [New agreement](https://claude.ai/artifact/UMvnacs3cuwmZLGS2piDdU#artboard-AgreementNew) | /finance/agreements/create | agreements/AgreementCreateForm.tsx, AgreementStudentsSection, AgreementTermsSections | G4 |
| [Change terms](https://claude.ai/artifact/UMvnacs3cuwmZLGS2piDdU#artboard-AgreementChange) | new: /finance/agreements/:agreementId/change | none (server PATCH exists, no UI) | G5 |
| [Student accounts](https://claude.ai/artifact/UMvnacs3cuwmZLGS2piDdU#artboard-Accounts) | /finance/accounts | routes/billing/accounts/index.tsx | G6 |
| [One student's account](https://claude.ai/artifact/UMvnacs3cuwmZLGS2piDdU#artboard-Account) | /finance/accounts/:studentId | routes/billing/accounts/$studentId.tsx + student-account/ | G7 |

The canvas notes carry the detail this plan relies on: what the app does today (FOUND IN THE APP), the data model (THE DATA, AS IT IS TODAY), the backend list (BACKEND THE BOARDS NEED) and the design rules (HOW THE BOARDS DECIDE).

**Out of scope:** Fee Structures, the Finance Overview page (its figures disagree with Invoices and Payments; a separate ticket), mobile layouts (their own sprint, per the owner), and any backend code (requested from the Platform Core agent, not written here).

## What we carry over

Each rule below came from owner feedback or a bug found while shipping Invoices and Payments. Every ticket is checked against them.

**Lists and search**

1. **A search looks everywhere the user could mean.** Invoices first searched only the month on screen (INV-420-2611-0091 vanished in Mangsir); the fix searches the whole year and then other years. Agreements search every status and year; accounts search every child.
2. **Search keeps what is typed.** The search box showed back the URL value, which was trimmed, so "anu kumari" became "anukumari". Query text is never trimmed on the way into the URL, only when matching.
3. **Real pages, never "Show 50 more".** Use the kit `Pager` (page numbers, 25/50/100, `?page=` and `?size=` in the URL, back to page 1 when what is listed changes, kept when a row opens).
4. **Filters that can only be empty don't combine.** "Drafts to issue" with Late on gave 0 rows. Picking a to-do flag clears the chips it contradicts; each flag says what it shows.
5. **Counts add up and match the server.** Every band figure on Invoices and Payments was checked against the raw API and matched. Each new band figure gets the same check on the preview, with the number recorded in the PR.
6. **Test records are named, not hidden.** Smoke-test terms and records ("PR129-SMOKE-DELETEME", "WAVE smoke (test)", payer "QA Test Payer") are left out of pickers and flagged in lists with `looksLikeTest`.
7. **Two people with the same name can be told apart.** Show the student number (and family) wherever a child is listed or picked.

**Money, dates and words**

8. NPR with lakh grouping, whole rupees unless there are paisa; BS date first, AD beneath; all dates in the school's time zone (the quick look once showed UTC dates).
9. One word for one thing across Finance: "Bill students", "Take a payment" (the Overview buttons still said "Batch invoices" until #584). New words here: Agreement, End agreement, Change terms, Previous dues.
10. No archetype words (IEMIS) in generic UI.

**Actions**

11. **A step that can't be undone says what happens, then asks once.** Issuing several drafts asked; issuing one from the quick look didn't, and an old draft became 191 days late without warning. Activate, End and Change terms all state their effect before the button.
12. **Don't offer what can't work.** "Send to guardian" showed on voided receipts; the refund dialog only said after submit that a receipt with a previous balance can't be part-refunded. Each action checks its rule before it is shown or pressed.
13. **Enter in a picker adds the pick.** On today's New agreement, Enter shows the child but does not add them. Every picker gets a test for Enter and for click.
14. **Concessions belong to approvers.** Counter discounts are Principal and TenantAdmin only (owner decision, edforge#1484). The UI hides concession controls with `useIsConcessionApprover`; the server still decides.

**Process**

15. **Backend gaps become stubs plus an issue, never workarounds.** A control that needs a missing endpoint calls `backendPending(...)` (toast + console line) and records nothing, as Take a payment does for discounts (B11).
16. **The route decides the file.** Trace URL → route → component before editing (CLAUDE.md); delete the old component in the same stack, with its locale keys.
17. **Check on the preview with real data, in the test school only.** The preview account can switch to the pilot school. Nothing is created, changed or cancelled there; all writes go to Scoggins. Name what was checked and what wasn't.
18. **Long jobs don't hang.** Bulk work over 25 students queued forever on Lambda; anything long is split into calls that finish, and the gap is reported to the backend.

## Backend requests

The boards show eleven things the server can't give yet. Each becomes one issue in shoaibrain/edforge for the Platform Core agent: what we need, why, the exact shape, the refusal codes and the tests we expect, like edforge#1484. Filed 21 Nov 2026 after approval: A1 #1486, A2 #1487, A3 #1488, A4 #1489, A5 #1490, A6 #1491, A7 #1492, A8 #1493, S1 #1494, S2 #1495, S3 #1496 (all in shoaibrain/edforge). The UI ships without waiting: each gap is either computed in the browser from data we already read (marked "estimate" on screen) or stubbed with `backendPending`.

| Id | Request | Unblocks | Until it lands |
| --- | --- | --- | --- |
| A1 | School-wide agreements summary: agreed, billed, collected, outstanding, not yet billed; counts in force, draft, ending in 30 days, not billed yet, behind, child left school | G1 band and to-do flags | Totals from every agreement row the list loads (41 at the pilot school fits one call); counts the server already sends (active, draft, students covered) |
| A2 | List filters and sort: late, not billed yet, ends before a date, grade, family; sort by owed and by end date | G1 chips and sort at scale | Filter and sort the loaded rows in the browser |
| A3 | Standard against agreed: what Fee Structures would bill each child for the covered fees over the term; per agreement and summed; a preview call with no write for create and change | G1 "−x% vs standard", G2 "What it replaces", G4 and G5 live figures | Estimate in the browser from Fee Structures (rate × billing cycles in the term, per grade), labelled "estimate" |
| A4 | Change terms from a date: version 2 applies from a chosen day; invoices already issued keep version 1 | G5 "From the next bill" | G5 sends today's PATCH (version 2 replaces terms at once) only when nothing is billed after the chosen date; otherwise stub |
| A5 | Payer as a link to a guardian (the student's Contact), phone and email read from it | G4 payer picked from the family's guardians | Copy the guardian's name and phone into today's free-text payer |
| A6 | Agreement letter PDF; the signed copy as an attachment | G2 and G4 "Letter PDF" | Stub |
| A7 | Principal may activate and approve versions (today TenantAdmin only) | Approve buttons for the principal | Show Approve only to TenantAdmin; others get Save as draft and "Ask to approve" (owner decision below) |
| A8 | Ending an agreement: an end date (now, a date, its own end); refused while its invoices still owe (409 with amounts); pro-rata of what was paid past the end; refund or keep recorded with the end | G3 End agreement | Settle-first checklist works now (Take a payment, Adjust charge, write-off all exist); the final End calls today's cancel only when ending now with nothing open; a scheduled or dated end is stubbed |
| S1 | Accounts summary by age (not due, 1–30, 31–60, 60+ days), previous dues apart, by grade; never-billed accounts counted | G6 band and by-grade chart | Totals and counts from today's summary call; age and grade stubbed with a "waiting on backend" note in the band |
| S2 | Accounts list filters and sort: late, previous dues, grade, family, on an agreement; sort by owed and days late; each row with overdue amount, oldest days late, next due, student number | G6 list | Filter by "owes" and search (today's API); rows show what the account row has; age bar from the open invoices of the quick-looked child only |
| S3 | Family view of accounts in one call | G6 Families view, G7 family card | Today's per-family summary (`/families/:id/summary`) one family at a time |

**Already open, not part of this plan:** edforge#1484 (counter discount at payment), and the bulk-invoice async jobs that stay queued on Lambda (to be filed with the handoff prompt written earlier).

## Tickets

All paths are under `apps/finance/src` unless named. Every ticket ends with the gates in Verification and a check on its PR's preview.

### G0 · Rules and URL state (no UI)

Pure functions the pages share, so the band, chips and rows can't disagree (as `lib/finance` did for Invoices):

- `lib/finance/agreements.ts`: `standingOf(agreement, today)` → draft, in force, behind, not billed yet, ending (30 days), ended (cancelled, superseded, expired), test; `termOnYear(from, to, yearStart, calendar, today)` → bar left/width, today mark, days left, day N of M; `standardForTerm(feeStructures, grade, feeTypes, from, to)` → per child, per fee: rate × cycles in the term (monthly, quarterly, once for annual and one-time unless already billed), the A3 estimate; `concession(agreed, standard)`; `settlement(detail, endDate, today)` → what's owed under it, what was paid past the end (pro-rata by days), drafts and unbilled parts.
- `lib/finance/accounts.ts`: `ageBuckets(openInvoices, today)` (not due, 1–30, 31–60, 60+), previous dues apart; `repeatsOf(child)` reusing `repeatedFees` (Aahil's five Admission Fee invoices).
- `lib/finance/search.ts`: `validateAgreementsSearch` and `validateAccountsSearch` (`q` kept as typed, `page`, `size`, chip, flag, grade, sort, view, `sel`), `withPageReset`.

Acceptance: each function has a unit test with the canvas figures (Chaudhary siblings: standard 29,400, agreed 20,000, −9,400 · 32%; Aahil: 73,200 of 93,200 from repeats).

### G1 · Agreements list

Rewrite `routes/billing/agreements/index.tsx` as the [Agreements board](https://claude.ai/artifact/UMvnacs3cuwmZLGS2piDdU#artboard-Main): one Pulse band (in force with families against single children; agreed money with collected, owed and not billed, and below-standard; to-do flags), toolbar (search by agreement, child, payer, phone; Replaces; Grade; Sort; List | Term map), chips In force · Drafts · Ended · All (Ended includes superseded, which today's filter can't find), rows with the term bar, children with student numbers, fee tags, agreed with standard struck, collected meter with owed or "not billed", standing pill; quick look on the right; `Pager`.

- Data: every agreement in the school with `useAgreements` drained in pages (`drainPages`, as `useYearInvoices` does), `studentNames` and `figures` from the list rows; Fee Structures for the estimate.
- Acceptance: In force and Drafts equal the server summary (`activeCount`, `draftCount`); chips add up to All; a search for a child finds their agreement whatever the chip; test records show "Looks like a test record"; Term map draws every row; quick look Approve shows only to an approver.
- Tests: view model (chips, flags, sort), search across statuses, Pager reset, URL round trip.

### G2 · One agreement

Rewrite `routes/billing/agreements/$agreementId.tsx` as the [agreement board](https://claude.ai/artifact/UMvnacs3cuwmZLGS2piDdU#artboard-AgreementPage): header (children, standing, version, payer, approved by; Take a payment, Change terms, Letter PDF (stub, A6), ⋯ with End agreement and Copy link); band (term ribbon with billing days and today; agreed money; against standard); Children; What it replaces (child × fee, standard rate × cycles, agreed, off); Invoices it priced (agreement share and other fees apart); What happened (audit trail or status history, invoices issued, and payments on those invoices from the payment history); Payer, Terms, Next.

- Drafts: the page says who can approve and shows Approve and start to a TenantAdmin (activate with today's conflict handling: `CONFLICTING_OPEN_INVOICES`, date warning). Cancelled and superseded keep today's banner and add "Replaced by version N" with a link.
- Acceptance: band figures equal `agreementTotals`; "Take 3,000" opens Take a payment with that child and invoice ticked; every invoice row opens its quick look in Invoices.
- Tests: history merge order, standard table for a fixed total and a per-student agreement.

### G3 · End agreement

Replace the inline cancel dialog with the [End agreement step](https://claude.ai/artifact/UMvnacs3cuwmZLGS2piDdU#artboard-AgreementCancel): 1 when (its own end, a date, made by mistake only while it priced nothing), 2 settle first (owed under it: Take a payment or Adjust charge or write-off, each an existing flow opened in place and re-read on return; paid past the end: refund through today's refund dialog, or keep), 3 why, then End.

- Until A8: "made by mistake", or "now" with nothing open, calls today's cancel; a dated or scheduled end calls `backendPending` and records nothing.
- Acceptance: End stays disabled while any line is open; the reason needs 5 characters; ending never changes an issued invoice.
- Tests: `settlement` cases (debt open, paid ahead, nothing open); the button's state.

### G4 · New agreement

Rewrite `routes/billing/agreements/create.tsx` as the [New agreement board](https://claude.ai/artifact/UMvnacs3cuwmZLGS2piDdU#artboard-AgreementNew), one page:

1. Who: the Bill students `WhoField` (children and families; a family brings its children; Enter adds, tested). Each child shows whether another agreement covers the term.
2. Payer: picked from the family's guardians (A5: copied into today's free-text payer), or someone else.
3. Term: chips from the academic year and its terms (`termsOf`, trial terms left out) plus dates; the term drawn on the year; at most 400 days.
4. Fees it replaces: cards with each child's standard for this term (G0 estimate); Tuition and other taxed fees disabled with the reason; fees already billed once (admission) say so.
5. Price: one family total (split like standard, equally, or by hand) or per child and fee; standard, agreed and off per child, live.
6. Name (generated: "Chaudhary siblings 2083") and staff notes.

On the right, the letter as the family reads it, the checks, and Approve and start (TenantAdmin: create then activate) or Save as draft. Acceptance: the request equals today's `CreateAgreementDto` (`fixed_total` allocation adds up to the total; `per_student` has a line per child × fee). Replaces `AgreementCreateForm`, `AgreementStudentsSection`, `AgreementTermsSections` (deleted in G8; `wizard-types` checks kept and reused).

### G5 · Change terms

New route `/finance/agreements/$agreementId/change`, the [Change terms board](https://claude.ai/artifact/UMvnacs3cuwmZLGS2piDdU#artboard-AgreementChange): from when, what changes (children, fees per child, price for what's still to bill), version 1 against version 2, what happens to issued invoices (nothing) and next bills, why, Approve version 2 or Save as draft.

- Add `updateAgreement` to `packages/finance-services` (PATCH `/finance/schools/:s/agreements/:id` with `version`) and `useUpdateAgreement`, with a route-shape test pinning the URL.
- Map server refusals: widening a fixed total after billing (`assertNoWideningAfterBilling`), more than 100 transaction items, TenantAdmin required.
- Until A4: send the PATCH only when nothing is billed after the chosen date; otherwise `backendPending`.

### G6 · Student accounts

Rewrite `routes/billing/accounts/index.tsx` as the [Student accounts board](https://claude.ai/artifact/UMvnacs3cuwmZLGS2piDdU#artboard-Accounts): band (owed now by age with previous dues apart; by grade, which filters; to-do: 60+ days late, billed twice or duplicate children, owe and never paid), chips Owes · Late · Previous dues · On an agreement · Nothing owed · All, rows with student number and brother or sister, age bar, previous dues, paid this year, last payment in BS; Children | Families; quick look (oldest first, repeats warning, family, Take a payment, Open account, Statement PDF); `Pager`.

- Until S1/S2: totals from today's summary; age, grade and the late chips stubbed in the band with a note; the list filters by owes and search; the age bar uses the open invoices of the child in the quick look.
- Acceptance: "Owes 288 of 292" equals the summary on Scoggins; the three "Aakash Kumar Sah" rows differ by student number and family; money shows paisa only where there is some (57,388.87).

### G7 · One student's account

Rewrite `routes/billing/accounts/$studentId.tsx` as the [account board](https://claude.ai/artifact/UMvnacs3cuwmZLGS2piDdU#artboard-Account): header (student number, family and siblings with balances, guardian; Take a payment, Statement PDF, Bill, ⋯ with Set previous dues and Copy link); band (owed now by age, this year paid against billed, check first); the repeats warning with "Review and cancel the N repeats" (opens Invoices filtered to those invoices); what he owes, oldest first, repeats marked; everything on the account by month with a running balance (default: this year, never an empty month), or Invoices; Family, Agreement, Previous dues cards.

- Family: add `getFamilySummary` / `useFamilySummary` for `/finance/schools/:s/families/:id/summary` (exists on the server, billing:view), with a URL test.
- Keeps what works today: statement periods and PDF, the 4-part cheque grouped in one ledger row, opening-balance edit (`useSetOpeningBalance`).

### G8 · Clean-up and hand-off

Delete the replaced components and their locale keys (en and ne), the StatBand use on these pages, and any test that only covered them; update the e2e specs that walk these pages; add the canvas export and this plan to `docs/design/wave-2/` like the Finance boards.

## Order of work and branches

The same shape that shipped Invoices and Payments:

1. File the backend issues A1–A8 and S1–S3 in shoaibrain/edforge as soon as this plan is approved, so the backend works in parallel.
2. Cut the epic branch `design/wave-2-agreements` from the frontend repo's `origin/main` in a fresh worktree, and open its epic PR to `main` (one Vercel preview for the whole set).
3. One ticket, one branch, one PR into the epic, stacked in this order: G0 → G1 → G2 → G3 → G5 → G4 → G6 → G7 → G8. Agreements first because they are the owner's ask; G3 and G5 come before G4 because they change the page G2 builds; the account pages last because they lean most on S1/S2.
4. Each PR: the gates, then its preview checked with Scoggins data, then you merge it into the epic. After a parent merges, retarget the next PR to the epic before merging it (stacked PRs don't move by themselves), and check the PR is still open before pushing to it.
5. When every ticket is in, one full pass of the epic preview (as for #582), the fixes in one PR, then you merge the epic to `main`.
6. As backend issues land: swap each stub for the real call in a small PR, recheck the figures it changes, and remove its `backendPending` entry.

## Verification

**Gates on every PR** (frontend repo): `pnpm --filter @edforge/finance typecheck`, `pnpm --filter @edforge/finance lint` (0 errors), `pnpm exec vitest run apps/finance packages/i18n packages/finance-services packages/ui`, `pnpm lint:test-collection`, the finance build, and the shell build with `VITE_API_URL=https://example.invalid`. New service calls get a test that pins the exact URL.

**On the preview, every PR:**

- Switch to **Scoggins Middle School** before anything else. The pilot school holds real data: open it only to read, never create, approve, change, end or pay there.
- Recompute each new figure from the API in the browser and record both numbers in the PR (as was done for Invoices: Mangsir 2,73,200 on 49 invoices, Late 178).
- Walk every control on the board the PR builds: chips, flags, search, sort, pages, quick look, each action to its dialog and back; one real write per action in Scoggins (create a draft, approve it, change its terms, end one), each named in the PR.
- Light and dark, English and Nepali; note any mixed numerals.
- Say what was not checked (for example a download, or a stubbed call).

**Data in Scoggins to use:** Chaudhary siblings (active, 3,000 late), Ansari family (cancelled, fully paid), Aahil Ansari's account (five Admission Fee invoices), the three Aakash Kumar Sah accounts. Make one new agreement for the Change terms and End checks rather than changing the existing ones.

## Decisions waiting on the owner

1. **Who approves an agreement and its version 2.** Today only a TenantAdmin; the server's own note calls the Principal rule "open to revisiting". Counter discounts went to Principal and TenantAdmin. Same rule here (A7)?
2. **Paid past the end: refund or keep by default.** The End step offers both; should the school's letter set a default ("fees are not returned")?
3. **The standard estimate.** Until A3 lands the "−x% vs standard" figures are computed in the browser and labelled "estimate". Show them that way, or hide them until the server sends them?
4. **Repeat charges already on accounts.** Aahil Ansari's four repeated Admission Fee invoices (NPR 73,200) are test data in Scoggins; the pilot school may have real ones. G7 points at them; cancelling them stays a person's decision.

## Risks and how we contain them

| Risk | Containment |
| --- | --- |
| Browser-side totals drift from what the server would say | Every figure comes from `lib/finance` with a unit test, is checked against the API on the preview, and is replaced by the server's when A1/S1 land |
| The standard estimate is wrong for a child (route, grade, a fee billed once) | Labelled "estimate"; the per-fee table shows how it was worked out; A3 replaces it |
| A stubbed action looks like it worked | `backendPending` records nothing and says so in a toast; the PR lists every stub |
| Large schools: one call for every agreement or account | Agreements drain in pages (41 at the pilot school); accounts stay server-paged until S2 |
| Editing the wrong file for a route | Trace URL → route → component first; delete the old component in the same stack |
| A write lands in the pilot school | Scoggins only, checked in the header before each write; read-only walks elsewhere |
| Concurrent agents in the shared checkout | One worktree per ticket off the epic's tip; `cd` before every git command; commit before switching |
