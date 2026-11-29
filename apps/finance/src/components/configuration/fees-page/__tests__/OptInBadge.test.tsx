import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('@edforge/finance-services', () => ({ useFeeAssignments: () => ({ data: [{ studentId: 'a' }, { studentId: 'b' }] }) }))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 's-1' }) }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k) }),
}))

import { OptInBadge } from '../OptInBadge'

describe('OptInBadge', () => {
  it('counts the students assigned to an opt-in fee', () => {
    render(<OptInBadge feeId="bus" />)
    expect(screen.getByText('feesPage.tags.optInCount:{"count":2}')).toBeInTheDocument()
  })
})
