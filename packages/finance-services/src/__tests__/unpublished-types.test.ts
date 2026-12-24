/**
 * The local copies of contracts @aibrains/shared-types doesn't have yet. When a
 * line fails the package has caught up: import its type and delete our copy.
 */
import { expect, it } from 'vitest'
import * as published from '@aibrains/shared-types'

it.each([
  ['counterMethodsResponseSchema', 'CounterMethods in useBillingTools.ts (edforge PR 2414)'],
  ['sectionBreakdownSchema', 'OwedBySection in useBillingTools.ts (edforge PR 2415)'],
  ['billedTwiceDecisionViewSchema', 'BilledTwiceDecision in useBillingTools.ts (edforge PR 2416)'],
  ['draftDuplicatesResponseSchema', 'DraftDuplicates in useBillingTools.ts (edforge PR 2417)'],
  ['initiateMultiPaymentResponseSchema', 'PayBillsStarted in useBillingTools.ts (edforge PR 2418)'],
  ['moneyRequestResponseSchema', 'the types marked "copy" in useMoneyRequests.ts (edforge PR 2469)'],
  ['refundReturnMethodEnum', 'the types marked "copy" in useRefundRequests.ts (edforge PR 2470)'],
  ['creditNoteReasonsResponseSchema', 'the types in useCreditNoteReasons.ts (edforge PR 2463)'],
])('%s is not published, so we keep %s', (schema, copy) => {
  expect(Object.keys(published), `Published now: replace ${copy}`).not.toContain(schema)
})

// Edforge keeps these in its own service for now, so any name that looks like theirs counts.
it.each([
  [/feeReminder/i, 'edforge PR 2485'],
  [/billingMessage/i, 'edforge PR 2521'],
  [/financeSwitch/i, 'edforge PR 2518'],
])('nothing like %s is published, so we keep the types in useFamilySends.ts (%s)', (name) => {
  expect(Object.keys(published).filter((known) => name.test(known)), 'Published now: replace them').toEqual([])
})
