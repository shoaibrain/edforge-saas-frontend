/// <reference types="@testing-library/jest-dom" />
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { AccountsBand } from '../AccountsBand'

vi.mock('@edforge/i18n', async () => ({
  ...(await vi.importActual<object>('@edforge/i18n')),
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o?.amount ? `${k}:${o.amount}` : k) }),
}))

const props = { owed: null, accounts: null, money: (n: number) => `NPR ${n}`, short: (n: number) => `${n}`, loading: false }

describe('AccountsBand extras', () => {
  it('shows the three biggest grades and the paid-ahead money when the server sends them', () => {
    render(
      <AccountsBand
        {...props}
        extras={{
          advances: { amount: 5000, accounts: 2 },
          byGrade: [
            { gradeLevel: '1', owed: 100, late: 0 },
            { gradeLevel: '2', owed: 400, late: 50 },
            { gradeLevel: '3', owed: 300, late: 0 },
            { gradeLevel: '4', owed: 200, late: 0 },
            { gradeLevel: '5', owed: 0, late: 0 },
          ],
        }}
      />,
    )
    expect(screen.getByText('NPR 5000')).toBeInTheDocument()
    expect(screen.getByText('accountsList.byGrade.late:50')).toBeInTheDocument()
    expect(screen.queryByText(/^1\s/)).not.toBeInTheDocument()
    expect(screen.getByText('400')).toBeInTheDocument()
  })

  it('adds nothing when the fields are absent', () => {
    render(<AccountsBand {...props} extras={{}} />)
    expect(screen.queryByText('accountsList.advances.label')).not.toBeInTheDocument()
    expect(screen.queryByText('accountsList.byGrade.label')).not.toBeInTheDocument()
  })
})
