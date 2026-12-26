/** Every school keeps a row that opens it, one still being set up included, and it stays out of the group's figures. */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'

const choose = vi.fn()
const navigate = vi.fn()
const pulse = { settled: true, today: { status: 'ready', taken: 2, total: 2, rate: 90 }, students: { marked: 100, enrolled: 100 }, studentsInYear: 100, money: null }
const empty = { settled: true, today: { status: 'no_school', taken: 0, total: 0, rate: null }, students: null, studentsInYear: null, money: null }

vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ refetchQueries: vi.fn() }) }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o?.n ? `${k} ${String(o.n)}` : k), i18n: { language: 'en' } }) }))
vi.mock('@edforge/abac', () => ({ useCanAccess: () => false }))
vi.mock('../../../../hooks/useSchoolChoices', () => ({
  useSchoolChoices: () => ({
    schools: [
      { id: 'a', name: 'Alder Ridge School', status: 'active' },
      { id: 'n', name: 'New Campus', status: 'setup' },
    ],
    activeSchoolId: 'a',
    isLoading: false,
    choose,
  }),
}))
vi.mock('../../../../hooks/useSchoolPulses', () => ({ useSchoolPulses: () => ({ a: pulse, n: empty }) }))
vi.mock('../../../../lib/shell-context', () => ({ useSettings: () => ({ timezone: 'UTC' }) }))
vi.mock('../../../../components/home/phone/hooks', () => ({ useWholeMoney: () => (n: number) => String(n) }))
vi.mock('../../../../components/layout/SchoolSwitcher', () => ({ Monogram: () => null }))
vi.mock('../../PageTitle', () => ({ PageTitle: ({ title }: { title: ReactNode }) => <h1>{title}</h1> }))
vi.mock('../../today/useTermName', () => ({ useTermName: () => undefined }))

import { AllSchools } from '../AllSchools'

describe('All schools', () => {
  it('keeps a school being set up visible and openable, outside the group’s figures', () => {
    render(<AllSchools />)
    expect(screen.getByText('allSchools.across 1')).toBeInTheDocument()
    const row = screen.getByRole('button', { name: /New Campus/ })
    expect(row).toHaveTextContent('allSchools.settingUp')
    fireEvent.click(row)
    expect(choose).toHaveBeenCalledWith('n')
    expect(navigate).toHaveBeenCalledWith({ to: '/home' })
  })
})
