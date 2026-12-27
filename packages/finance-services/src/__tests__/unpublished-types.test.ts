/**
 * The local copies of contracts @aibrains/shared-types doesn't have yet. When a
 * line fails the package has caught up: import its type and delete our copy.
 */
import { expect, it } from 'vitest'
import * as published from '@aibrains/shared-types'

// Edforge keeps these in its own service for now, so any name that looks like theirs counts.
it.each([
  [/feeReminder/i, 'edforge PR 2485'],
  [/billingMessage/i, 'edforge PR 2521'],
  [/financeSwitch/i, 'edforge PR 2518'],
])('nothing like %s is published, so we keep the types in useFamilySends.ts (%s)', (name) => {
  expect(Object.keys(published).filter((known) => name.test(known)), 'Published now: replace them').toEqual([])
})
