import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { getSchoolAvatar, getStaffAvatar, getStudentAvatar, getUserAvatar } from '../avatar'
import { Avatar } from '../components/Avatar'
import { IdentityCell } from '../components/IdentityCell'

describe('local avatars', () => {
  it('returns an SVG data URI, deterministic per seed', () => {
    const a = getStudentAvatar('stu-1')
    expect(a.startsWith('data:image/svg+xml')).toBe(true)
    expect(getStudentAvatar('stu-1')).toBe(a)
    expect(getStudentAvatar('stu-2')).not.toBe(a)
  })

  it('uses a different style for staff/users than for students', () => {
    expect(getStaffAvatar('x')).not.toBe(getStudentAvatar('x'))
    expect(getUserAvatar('x')).toBe(getStaffAvatar('x'))
    expect(getSchoolAvatar('Saraswati School').startsWith('data:image/svg+xml')).toBe(true)
  })

  it('keys the cache on size', () => {
    expect(getStudentAvatar('s', { size: 40 })).not.toBe(getStudentAvatar('s', { size: 80 }))
  })

  it('<Avatar src> renders the local image; a name alone renders initials and no image', () => {
    const { container, rerender } = render(<Avatar name="Sita Rai" src={getUserAvatar('user-1')} />)
    const img = container.querySelector('img')
    expect(img?.getAttribute('src')).toMatch(/^data:image\/svg\+xml/)

    rerender(<Avatar name="Sita Rai" />)
    expect(container.querySelector('img')).toBeNull()
    expect(container.textContent).toContain('SR')
  })

  it('<IdentityCell> without avatarSrc renders initials, never a remote URL', () => {
    const { container } = render(<IdentityCell name="Bikash Thapa" />)
    expect(container.querySelector('img')).toBeNull()
    expect(container.textContent).toContain('BT')
  })
})
