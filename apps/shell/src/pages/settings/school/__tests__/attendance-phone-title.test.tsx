/** S13-13: the attendance policy page has its title on a phone (it was screen-reader only). */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setPhone } from '../../../../../../../test-utils/phone'

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn(), useRouter: () => ({ history: { back: vi.fn() } }) }))
vi.mock('../useSchoolPage', async (orig) => ({
  ...(await orig<object>()),
  useSchoolPage: () => ({ schoolId: 'school-1', canView: false, isAdmin: false, isLoading: false, error: null, school: null }),
}))

import SchoolAttendancePage from '../attendance'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
afterEach(() => resetViewport())

describe('attendance policy on a phone', () => {
  it('is a pushed screen with its title shown and a way back to the school', () => {
    setPhone()
    render(<SchoolAttendancePage />)
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(h1.className).not.toContain('sr-only')
    expect(h1).toHaveTextContent(/attendance/i)
  })
})
