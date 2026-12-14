import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import type { RosterCounts } from '../../../lib/people'
import { StaffBand } from '../StaffBand'

const counts = {
  onStaff: 24,
  working: 24,
  away: 0,
  suspended: 0,
  left: 0,
  leftThisYear: 0,
  cantSignIn: 0,
  login: { active: 20, invited: 2, none: 2, disabled: 0 },
  flags: { leftlogin: 0, nologin: 0, invited: 0, noroom: 0, nophone: 0 },
} as unknown as RosterCounts

const show = (closed: boolean) => render(<StaffBand counts={counts} loading={false} closed={closed} onFlag={vi.fn()} onSeeAway={vi.fn()} />)

describe('Staff band on a day off', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })

  it('counts who is working on a school day', () => {
    show(false)
    expect(screen.getByText('of 24 on staff')).toBeInTheDocument()
  })

  it('says there is no school instead of "24 of 24" on a holiday', () => {
    show(true)
    expect(screen.getByText('No school today')).toBeInTheDocument()
    expect(screen.queryByText('of 24 on staff')).not.toBeInTheDocument()
  })
})
