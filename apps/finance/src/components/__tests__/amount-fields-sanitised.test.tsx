/**
 * FIN-2.0 review fix: every money field keeps only a valid amount as it is
 * typed. `1e5` and `-5` leave the field as it was, `12.345` is cut to
 * `12.34`, and Devanagari digits are read as 0–9.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, fireEvent, cleanup, screen } from '@testing-library/react'
import { useState } from 'react'

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
}))
vi.mock('../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', dateFormat: 'YYYY-MM-DD', locale: 'en-US', timezone: 'Asia/Kathmandu' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@edforge/types/use-currency', () => ({ useCurrency: () => ({ format: (n: number) => String(n) }) }))
vi.mock('@edforge/finance-services', () => ({
  useBulkAdjustBalances: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useAsyncBulkJob: () => ({ data: undefined }),
}))
vi.mock('framer-motion', () => {
  // One stable component per tag: a fresh one per access would remount the tree on every render.
  const cache: Record<string, unknown> = {}
  const make = (tag: string) =>
    function Motion({ children, initial: _i, animate: _a, exit: _e, transition: _t, ...rest }: Record<string, unknown>) {
      const Tag = tag as 'div'
      return <Tag {...rest}>{children as React.ReactNode}</Tag>
    }
  return {
    AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    motion: new Proxy({}, { get: (_t, tag: string) => (cache[tag] ??= make(tag)) }),
  }
})

import { BulkAdjustBalanceDrawer } from '../billing/BulkAdjustBalanceDrawer'
import { PriceSection } from '../billing/agreement-new/NewAgreementSections'
import { initialWizardState } from '../billing/agreements/wizard-types'
import { FeeStructureForm } from '../configuration/FeeStructureForm'

afterEach(cleanup)

/** Types each value in turn and returns what the field shows after each. */
function typeEach(input: HTMLInputElement, values: string[]): string[] {
  return values.map((v) => {
    fireEvent.change(input, { target: { value: v } })
    return input.value
  })
}

const CASES = ['50', '1e5', '-5', '12.345', '१२५'] as const
const EXPECTED = ['50', '50', '50', '12.34', '125']

describe('sanitised amount fields', () => {
  it('BulkAdjustBalanceDrawer amount', () => {
    render(
      <BulkAdjustBalanceDrawer
        open
        onClose={vi.fn()}
        accounts={[{ id: 'acc-1', studentId: 'stu-1', studentName: 'Aarav', balance: 0 } as never]}
        schoolId="school-1"
        onComplete={vi.fn()}
      />,
    )
    const input = document.getElementById('bulk-adjust-amount') as HTMLInputElement
    expect(typeEach(input, [...CASES])).toEqual(EXPECTED)
  })

  it('new agreement total for the term (fixed total)', () => {
    function Harness() {
      const [totalAmount, setTotal] = useState('')
      const m = {
        state: { ...initialWizardState(), totalAmount },
        patch: (p: { totalAmount?: string }) => {
          if (p.totalAmount !== undefined) setTotal(p.totalAmount)
        },
        tried: false,
        split: 'standard',
        setSplit: () => {},
        members: [],
        price: { children: [], standard: { students: [], total: 0, taxed: [] }, standardTotal: 0, agreedTotal: 0, off: 0, percent: null },
      }
      return <PriceSection m={m as never} money={String} currency="NPR" />
    }
    render(<Harness />)
    const input = screen.getAllByRole('textbox').find((el) => el.getAttribute('inputmode') === 'decimal') as HTMLInputElement
    expect(typeEach(input, [...CASES])).toEqual(EXPECTED)
  })

  it('FeeStructureForm amount', () => {
    render(<FeeStructureForm academicYears={[]} gradeOptions={[]} onSubmit={vi.fn()} onClose={vi.fn()} currency="NPR" />)
    const input = screen.getByLabelText('feeStructure.fields.amount') as HTMLInputElement
    expect(input.getAttribute('inputmode')).toBe('decimal')
    expect(typeEach(input, [...CASES])).toEqual(EXPECTED)
  })
})
