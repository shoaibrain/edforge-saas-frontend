import { describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { fireEvent, render } from '@testing-library/react'
import { avatarUrl, personPicture, sha256Hex } from '../avatar'
import { Avatar } from '../components/Avatar'
import { RowInitials } from '../components/hig/GroupedList'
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

describe('personPicture', () => {
  it('prefers photoUrl when non-empty', () => {
    expect(personPicture('student', STUDENT, 'https://cdn.example.com/photo.jpg')).toBe('https://cdn.example.com/photo.jpg')
    expect(personPicture('staff', 'not-a-uuid', 'https://cdn.example.com/staff.jpg')).toBe('https://cdn.example.com/staff.jpg')
  })

  it('falls back to avatarUrl for a UUID when photoUrl is absent or blank', () => {
    expect(personPicture('student', STUDENT)).toBe(avatarUrl('student', STUDENT))
    expect(personPicture('staff', STAFF, null)).toBe(avatarUrl('staff', STAFF))
    expect(personPicture('user', STAFF, '   ')).toBe(avatarUrl('user', STAFF))
  })

  it('returns undefined for a name or empty id when there is no photo', () => {
    expect(personPicture('student', 'Sita Rai')).toBeUndefined()
    expect(personPicture('staff', '')).toBeUndefined()
    expect(personPicture('user', undefined)).toBeUndefined()
  })
})

describe('<Avatar>', () => {
  it('never draws a generated picture: a generated src gives the initials (I-7)', () => {
    const { container, rerender } = render(<Avatar name="Sita Rai" src={avatarUrl('staff', STAFF)} />)
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('[data-initials="SR"]')).not.toBeNull()
    expect(container.firstElementChild).toHaveAttribute('data-avatar', 'initials')

    rerender(<Avatar name="Sita Rai" personKind="student" personId={STUDENT} />)
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('[data-initials="SR"]')).not.toBeNull()
  })

  it('falls back to initials on a photo load error, and retries for a new src', () => {
    const { container, rerender } = render(<Avatar name="Sita Rai" src="https://photos.test/a.jpg" />)
    fireEvent.error(container.querySelector('img')!)
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('[data-initials="SR"]')).not.toBeNull()

    rerender(<Avatar name="Sita Rai" src="https://photos.test/b.jpg" />)
    expect(container.querySelector('img')).not.toBeNull()
  })

  it('<IdentityCell> without avatarSrc renders initials', () => {
    const { container } = render(<IdentityCell name="Bikash Thapa" />)
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('[data-initials="BT"]')).not.toBeNull()
  })
})

describe('initialsOf and <Monogram> (R1, R2)', () => {
  it('takes the first letter of the first two words, whole for Devanagari', async () => {
    const { initialsOf } = await import('../components/Monogram')
    expect(initialsOf('Bibek Thapa')).toBe('BT')
    expect(initialsOf('  asha   kumari rai ')).toBe('AK')
    expect(initialsOf('सीता राई')).toBe('सर')
    expect(initialsOf('Shree Janata School', 3)).toBe('SJS')
    expect(initialsOf('')).toBe('')
    expect(initialsOf(undefined)).toBe('')
  })

  it('a person goes by first and last name, in their own script', async () => {
    const { personInitialsOf } = await import('../components/Monogram')
    expect(personInitialsOf('  asha   kumari rai ')).toBe('AR')
    expect(personInitialsOf('सीता कुमारी राई')).toBe('सर')
    expect(personInitialsOf('Sita')).toBe('S')
    expect(personInitialsOf(undefined)).toBe('')
  })

  it('draws the letters as content: silent alone, an image with a label', async () => {
    const { Monogram } = await import('../components/Monogram')
    const { container, getByRole } = render(
      <>
        <Monogram text="BT" />
        <Monogram text="4" label="4 schools" />
      </>,
    )
    const [silent, named] = Array.from(container.querySelectorAll('[data-initials]'))
    expect(silent).toHaveAttribute('aria-hidden', 'true')
    expect(silent.textContent).toBe('')
    expect(named).toBe(getByRole('img', { name: '4 schools' }))
  })
})

describe('<Avatar> names (R1)', () => {
  it('is an image named for the person when it stands alone, photo or not', () => {
    const { getByRole, rerender } = render(<Avatar name="Asha Rai" />)
    expect(getByRole('img', { name: 'Asha Rai' })).toBeInTheDocument()
    rerender(<Avatar name="Asha Rai" src="/avatar/v1/lorelei/abc.svg" />)
    expect(getByRole('img', { name: 'Asha Rai' })).toBeInTheDocument()
  })

  it('is silent when decorative, aria-hidden or alt="", so the name beside it is read once', () => {
    for (const props of [{ decorative: true }, { 'aria-hidden': true as const }, { alt: '' }]) {
      const { container, unmount } = render(<Avatar name="Asha Rai" {...props} />)
      expect(container.querySelector('[role="img"]')).toBeNull()
      expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true')
      unmount()
    }
  })

  it('RowInitials renders a photo when src is one, initials for a generated src, and falls back to initials on error', () => {
    const { container, rerender } = render(<RowInitials name="Asha Rai" src="https://photos.test/asha.jpg" />)
    const img = container.querySelector('img')
    expect(img).toHaveAttribute('src', 'https://photos.test/asha.jpg')
    fireEvent.error(img!)
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('[data-initials="AR"]')).not.toBeNull()

    rerender(<RowInitials name="Bikram Thapa" src="/avatar/v1/staff/abc" />)
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('[data-initials="BT"]')).not.toBeNull()
  })

})

describe('<Avatar> photo first (R-63)', () => {
  const PHOTO = 'https://photos.test/own.jpg'
  const SCHOOL = 'https://photos.test/school.jpg'

  it('shows the initials until the photo loads, then fades the photo in over them', () => {
    const { container } = render(<Avatar name="Sita Rai" personKind="student" personId={STUDENT} photoUrl={PHOTO} />)
    const imgs = container.querySelectorAll('img')
    expect(imgs).toHaveLength(1)
    const photo = imgs[0]
    expect(photo).toHaveAttribute('src', PHOTO)
    expect(photo).toHaveAttribute('loading', 'lazy')
    expect(photo).toHaveAttribute('data-clarity-mask', 'true')
    expect(photo.className).toContain('opacity-0')
    expect(photo.className).toContain('duration-[var(--duration-fast)]')
    expect(photo.className).toContain('motion-reduce:transition-none')
    expect(container.querySelector('[data-initials="SR"]')).not.toBeNull()
    expect(container.firstElementChild!.className).not.toContain('bg-transparent')
    fireEvent.load(photo)
    // The initials and their ground leave only after the fade, so it never dips to an empty circle.
    const covered = [container.firstElementChild!, container.querySelector('[data-initials="SR"]')!]
    expect(covered[0].className).toContain('bg-transparent')
    expect(covered[1].className).toContain('invisible')
    for (const el of covered) expect(el.className).toContain('delay-[var(--duration-fast)]')
    expect(photo.className).toContain('opacity-100')
    expect(photo.className).toContain('absolute')
  })

  it('draws a photo already in memory at once, on screen or not', () => {
    for (const src of ['data:image/png;base64,AA==', 'blob:http://localhost/photo']) {
      const { container } = render(<Avatar name="Sita Rai" photoUrl={src} />)
      expect(container.querySelector('img')).toHaveAttribute('loading', 'eager')
    }
  })

  it('keeps the initials beneath a loading photo when there is no generated picture', () => {
    const { container } = render(<Avatar name="सीता राई" photoUrl={PHOTO} />)
    expect(container.querySelector('[data-initials="सर"]')).not.toBeNull()
    fireEvent.load(container.querySelector('img[data-clarity-mask]')!)
    expect(container.querySelector('[data-initials="सर"]')).not.toBeNull()
    expect(container.firstElementChild).toHaveAttribute('data-avatar', 'photo')
  })

  it('draws 14px initials in the 40px circle, as the review does', () => {
    const { container } = render(<Avatar name="Nisha Bhandari" />)
    expect(container.firstElementChild).toHaveClass('w-10', 'h-10', 'text-sm')
  })

  it('masks only real photos from session replay', () => {
    const { container } = render(<Avatar name="Sita Rai" personKind="student" personId={STUDENT} photoUrl={PHOTO} />)
    const masked = Array.from(container.querySelectorAll('[data-clarity-mask]'))
    expect(masked.map((e) => e.getAttribute('src'))).toEqual([PHOTO])
    const { container: noPhoto } = render(<Avatar name="Sita Rai" personKind="student" personId={STUDENT} />)
    expect(noPhoto.querySelector('[data-clarity-mask]')).toBeNull()
  })

  it('falls from the own photo to the school photo to initials', () => {
    const { container } = render(
      <Avatar name="Sita Rai" personKind="staff" personId={STAFF} photoUrl={PHOTO} schoolPhotoUrl={SCHOOL} />,
    )
    const photoImg = () => container.querySelector('img[data-clarity-mask]')
    expect(photoImg()).toHaveAttribute('src', PHOTO)
    fireEvent.error(photoImg()!)
    expect(photoImg()).toHaveAttribute('src', SCHOOL)
    fireEvent.error(photoImg()!)
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('[data-initials="SR"]')).not.toBeNull()
  })

  it('shows initials only when nothing else exists, in the script of the name', () => {
    const { container } = render(<Avatar name="सीता राई" />)
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('[data-initials="सर"]')).not.toBeNull()
    expect(container.firstElementChild).toHaveAttribute('data-avatar', 'initials')
  })

  it('treats a legacy src as a photo unless it is a generated picture, which shows nothing but initials', () => {
    const { container, rerender } = render(<Avatar name="Sita Rai" src={PHOTO} />)
    expect(container.querySelector('img')).toHaveAttribute('data-clarity-mask', 'true')
    rerender(<Avatar name="Sita Rai" src={avatarUrl('student', STUDENT)} />)
    expect(container.querySelector('img')).toBeNull()
  })

  it('on an official paper shows the photo, else the initials on the paper ground in every theme', () => {
    const { container, rerender } = render(<Avatar official name="Sita Rai" personKind="student" personId={STUDENT} />)
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('[data-initials]')).toHaveAttribute('data-initials', 'SR')
    expect(container.firstElementChild).toHaveAttribute('data-avatar', 'initials')
    expect(container.firstElementChild).toHaveClass('sp-initials')
    expect(container.querySelector('[data-initials]')).not.toHaveClass('text-[rgb(var(--text-secondary))]')
    rerender(<Avatar official name="Sita Rai" personKind="student" personId={STUDENT} photoUrl={PHOTO} />)
    expect(container.querySelectorAll('img')).toHaveLength(1)
    expect(container.querySelector('img')).toHaveAttribute('src', PHOTO)
  })
})

describe('Avatar sizes follow the frame', () => {
  it.each([
    ['sm', 'w-7', 'h-7', 'text-2xs'],
    ['stack', 'w-8', 'h-8', 'text-2xs'],
    ['md', 'w-10', 'h-10', 'text-sm'],
    ['xl', 'w-16', 'h-16', 'text-phone-title3'],
  ] as const)('%s', (size, w, h, text) => {
    const { container } = render(<Avatar name="Ryan Bennett" size={size} />)
    const el = container.firstElementChild as HTMLElement
    expect(el.className).toContain(w)
    expect(el.className).toContain(h)
    expect(el.className).toContain(text)
  })
})
