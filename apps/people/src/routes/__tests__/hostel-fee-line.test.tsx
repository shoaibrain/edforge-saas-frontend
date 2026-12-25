import { render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { HostelFeeLine } from '../residence/HostelFeeLine'

const state = vi.hoisted(() => ({ fees: undefined as unknown, feeId: 'f1' as string | undefined }))
vi.mock('@edforge/api-client/hooks', () => ({ useResidences: () => ({ data: [{ residenceId: 'r1', hostelFeeStructureId: state.feeId }] }) }))
vi.mock('@edforge/finance-services', () => ({ useFeeStructures: () => ({ data: state.fees }) }))
vi.mock('@edforge/date-utils', () => ({ useSchoolSettings: () => ({ currency: 'USD' }) }))

const line = () => render(<HostelFeeLine schoolId="s" residenceId="r1" />)

describe('the hostel fee before a bed is given', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })

  it('says the fee is added when the amount cannot be read', () => {
    line()
    expect(screen.getByText('This adds the hostel fee to the family’s account.')).toBeInTheDocument()
  })

  it('names the amount to whoever may read fees', () => {
    state.fees = [{ id: 'f1', amount: 2850, frequency: 'monthly' }]
    line()
    expect(screen.getByText(/2,850.* a month\./)).toBeInTheDocument()
  })

  it('says nothing where the residence charges no fee', () => {
    state.feeId = undefined
    const { container } = line()
    expect(container).toBeEmptyDOMElement()
  })
})
