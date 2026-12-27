import '@testing-library/jest-dom/vitest'
import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'
import { NewAgreementSide } from '../NewAgreementSide'
import type { NewAgreement } from '../useNewAgreement'

function makeModel(overrides: Partial<NewAgreement> = {}): NewAgreement {
  return {
    kind: 'english',
    state: {
      payerName: 'Sita Rai',
      payerRelation: 'mother',
      payerPhone: '9800000000',
      effectiveFrom: '2026-04-14',
      effectiveTo: '2027-04-13',
      agreementType: 'fixed_total',
      coveredFeeTypes: ['tuition'],
      agreedTotal: '40000',
      childAmounts: { s1: '40000' },
      title: 'Tuition agreement',
      notes: '',
      children: [],
    },
    members: [{ studentId: 's1', studentName: 'Aarav Rai', gradeLevel: '5' }],
    price: {
      standardTotal: 50000,
      agreedTotal: 40000,
      children: [{ studentId: 's1', standard: 50000, agreed: 40000 }],
    },
    dateErrors: {},
    taxedFees: [],
    conflicts: new Map(),
    unchecked: new Set(),
    conflictsLoading: false,
    errors: [],
    tried: false,
    saving: false,
    canManage: true,
    isTenantAdmin: true,
    save: vi.fn(),
    ...overrides,
  } as unknown as NewAgreement
}

describe('NewAgreementSide (#1133)', () => {
  it('does not say there is no clash while a student could not be checked', async () => {
    await initI18n().changeLanguage('en')
    const clash = () => screen.getByText(/other agreement/i).closest('li') as HTMLElement
    const { unmount } = render(<NewAgreementSide m={makeModel()} money={(n) => `$${n}`} lang="en" />)
    const checked = clash().innerHTML
    unmount()
    render(<NewAgreementSide m={makeModel({ unchecked: new Set(['st1']) })} money={(n) => `$${n}`} lang="en" />)
    expect(clash().innerHTML).not.toBe(checked)
  })

  it('renders Save as draft before Approve and start, and requires confirmation before approving', async () => {
    await initI18n().changeLanguage('en')
    const user = userEvent.setup()
    const save = vi.fn()
    render(<NewAgreementSide m={makeModel({ save })} money={(n) => `NPR ${n}`} lang="en" />)

    const buttons = screen.getAllByRole('button')
    const draftIdx = buttons.findIndex((b) => b.textContent?.includes('Save as draft'))
    const approveIdx = buttons.findIndex((b) => b.textContent?.includes('Approve and start'))
    expect(draftIdx).toBeGreaterThan(-1)
    expect(approveIdx).toBeGreaterThan(draftIdx)

    await user.click(buttons[approveIdx])
    expect(save).not.toHaveBeenCalled()

    const heading = await screen.findByText('Approve and start billing?')
    const dialog = heading.closest('[role="alertdialog"], [role="dialog"]') as HTMLElement
    expect(dialog).toBeTruthy()
    expect(within(dialog).getByText(/starts billing at the agreed amounts/i)).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(save).not.toHaveBeenCalled()

    await user.click(screen.getAllByRole('button')[approveIdx])
    const heading2 = await screen.findByText('Approve and start billing?')
    const dialog2 = heading2.closest('[role="alertdialog"], [role="dialog"]') as HTMLElement
    await user.click(within(dialog2).getByRole('button', { name: 'Approve and start' }))
    expect(save).toHaveBeenCalledWith(true)
  })
})
