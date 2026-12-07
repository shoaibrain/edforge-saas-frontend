/** The phone school overview's status: the shared StatusBadge and tone (S13-04, audit §10.3). */
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { SchoolRecord } from '@/services/tenant.service'

vi.mock('@edforge/i18n', async (orig) => ({
  ...(await orig<object>()),
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
}))

import { Identity } from '../PhoneSchoolOverview'

const school = (status: string) => ({ id: 's', name: 'S', status, code: '', address: {} }) as unknown as SchoolRecord

describe('phone school status', () => {
  it('is a StatusBadge on the school status tone, never raw dot classes', () => {
    const { unmount } = render(<Identity school={school('suspended')} />)
    expect(screen.getByText('schoolPages.overview.status.suspended').className).toContain('--state-warning-bg')
    unmount()
    render(<Identity school={school('active')} />)
    expect(screen.getByText('schoolPages.overview.status.active').className).toContain('--state-success-bg')
    expect(document.querySelector('.rounded-full.h-2')).toBeNull()
  })
})
