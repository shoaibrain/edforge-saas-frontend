/**
 * The directory's staff drawer offers "Give login" in System access for a
 * staff member who can have one, and says "Archive" where it said "Delete".
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'
import type { StaffResponseDto } from '@aibrains/shared-types'

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))

import { StaffDrawer } from '../StaffDrawer'

const STAFF = {
  staffId: 'staff-1',
  staffUniqueId: 'ST-001',
  firstName: 'Asha',
  lastSurname: 'Rai',
  email: 'asha@school.example',
  role: 'teacher',
  employmentStatus: 'active',
} as StaffResponseDto

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

describe('StaffDrawer', () => {
  it('offers Give login to a staff member without one', async () => {
    const user = userEvent.setup()
    const onGiveLogin = vi.fn()
    render(<StaffDrawer open staff={STAFF} onClose={vi.fn()} onGiveLogin={onGiveLogin} onDelete={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: 'Give login' }))
    expect(onGiveLogin).toHaveBeenCalledWith(STAFF)
    await user.click(screen.getByRole('button', { name: 'Actions' }))
    expect(screen.getByRole('button', { name: 'Archive staff member' })).toBeInTheDocument()
  })

  it.each([
    ['who already has a login', { userId: 'user-1' }],
    ['whose employment has ended', { employmentStatus: 'resigned' }],
    ['who is suspended', { employmentStatus: 'suspended' }],
  ])('offers no login to someone %s', (_, extra) => {
    render(<StaffDrawer open staff={{ ...STAFF, ...extra } as StaffResponseDto} onClose={vi.fn()} onGiveLogin={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'Give login' })).not.toBeInTheDocument()
  })
})
