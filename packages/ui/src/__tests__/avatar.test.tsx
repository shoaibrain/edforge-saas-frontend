import { describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { fireEvent, render } from '@testing-library/react'
import { avatarUrl, sha256Hex } from '../avatar'
import { Avatar } from '../components/Avatar'
import { IdentityCell } from '../components/IdentityCell'

const STUDENT = '6f1c2a3e-1b2c-4d5e-8f90-123456789abc'
const STAFF = '0b7e8f9a-2c3d-4e5f-9a0b-abcdefabcdef'
const nodeSha = (s: string) => createHash('sha256').update(s).digest('hex')

describe('sha256Hex', () => {
  it.each(['', 'abc', STUDENT, 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64), 'x'.repeat(200)])(
    'matches node:crypto for %#',
    (s) => expect(sha256Hex(s)).toBe(nodeSha(s)),
  )
})

describe('avatarUrl', () => {
  it('builds a same-origin URL from a truncated hash of the id, never the id', () => {
    const url = avatarUrl('student', STUDENT)!
    expect(url).toBe(`/avatar/v1/adventurer/${nodeSha(STUDENT).slice(0, 32)}.svg`)
    expect(url).not.toContain(STUDENT)
    expect(url).not.toContain(STUDENT.slice(0, 8))
  })

  it('uses lorelei for staff and users, adventurer for students', () => {
    expect(avatarUrl('staff', STAFF)).toMatch(/^\/avatar\/v1\/lorelei\/[0-9a-f]{32}\.svg$/)
    expect(avatarUrl('user', STAFF)).toBe(avatarUrl('staff', STAFF))
    expect(avatarUrl('student', STAFF)).toMatch(/^\/avatar\/v1\/adventurer\//)
  })

  it('is case-insensitive in the id, so one person gets one picture', () => {
    expect(avatarUrl('student', STUDENT.toUpperCase())).toBe(avatarUrl('student', STUDENT))
  })

  it.each([
    ['a name', 'Sita Rai'],
    ['a one-word name', 'Sita'],
    ['an email', 'sita@example.com'],
    ['a short id', 'stu-1'],
    ['an empty string', ''],
    ['a uuid with spaces', ` ${STUDENT}`],
    ['a uuid with a suffix', `${STUDENT}x`],
    ['undefined', undefined],
    ['null', null],
  ])('rejects %s', (_label, id) => {
    expect(avatarUrl('student', id as string | undefined)).toBeUndefined()
  })
})

describe('<Avatar>', () => {
  it('renders the picture lazily, and initials without a src', () => {
    const { container, rerender } = render(<Avatar name="Sita Rai" src={avatarUrl('staff', STAFF)} />)
    const img = container.querySelector('img')!
    expect(img.getAttribute('src')).toMatch(/^\/avatar\/v1\/lorelei\//)
    expect(img.getAttribute('loading')).toBe('lazy')
    expect(img.getAttribute('decoding')).toBe('async')

    rerender(<Avatar name="Sita Rai" src={avatarUrl('staff', 'Sita Rai')} />)
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('[data-initials="SR"]')).not.toBeNull()
  })

  it('falls back to initials on a load error, and retries for a new src', () => {
    const { container, rerender } = render(<Avatar name="Sita Rai" src={avatarUrl('staff', STAFF)} />)
    fireEvent.error(container.querySelector('img')!)
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('[data-initials="SR"]')).not.toBeNull()

    rerender(<Avatar name="Sita Rai" src={avatarUrl('student', STUDENT)} />)
    expect(container.querySelector('img')).not.toBeNull()
  })

  it('<IdentityCell> without avatarSrc renders initials', () => {
    const { container } = render(<IdentityCell name="Bikash Thapa" />)
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('[data-initials="BT"]')).not.toBeNull()
  })
})
