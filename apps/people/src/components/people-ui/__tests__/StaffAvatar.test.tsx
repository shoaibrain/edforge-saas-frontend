/// <reference types="@testing-library/jest-dom" />
/**
 * Staff rows show the person's own photo (A-1), read with the token in its
 * 96px copy (FS-10), else their initials (I-7); a row without a photo
 * reads nothing.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { StaffAvatar } from '../StaffAvatar'
import { PersonCell } from '../parts'
import { StaffLeaveRow } from '../../leave/StaffLeaveRow'
import { leave, roster, staff } from '../../../routes/phone/__tests__/phone'

const read = vi.hoisted(() => vi.fn((path: string | null | undefined) => (path ? `blob:${path}` : null)))
vi.mock('@edforge/api-client/photos', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useApiImage: (path: string | null | undefined) => read(path),
}))

vi.mock('../../../routes/phone/push', () => ({ usePush: () => () => ({ href: '/people/staff/x', onPress: vi.fn() }) }))
vi.mock('@tanstack/react-router', async (orig) => ({ ...(await orig<object>()), useSearch: () => ({}) }))

const STAFF = '9e8d7c6b-aaaa-4bbb-8ccc-ddddeeeeffff'
const PHOTO = `/staff/${STAFF}/photo?v=4`
const ROW_PHOTO = `blob:/staff/${STAFF}/photo?v=4&size=96`

const imgOf = (root: HTMLElement, src: string) => Array.from(root.querySelectorAll('img')).find((img) => img.getAttribute('src') === src) ?? null

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => read.mockClear())

describe('StaffAvatar', () => {
  it('reads the 96px copy of the staff photo and shows it', () => {
    const { container } = render(<StaffAvatar decorative name="Anita Gurung" staffId={STAFF} photoUrl={PHOTO} />)
    expect(read).toHaveBeenCalledWith(`/staff/${STAFF}/photo?v=4&size=96`)
    expect(container.querySelector('[data-avatar]')).toHaveAttribute('data-avatar', 'photo')
    expect(imgOf(container, ROW_PHOTO)).toHaveAttribute('data-clarity-mask', 'true')
  })

  it('reads nothing without a photo and shows the initials (I-7)', () => {
    const { container } = render(<StaffAvatar decorative name="Anita Gurung" staffId={STAFF} />)
    expect(read).not.toHaveBeenCalled()
    expect(container.querySelector('[data-avatar]')).toHaveAttribute('data-avatar', 'initials')
    expect(container.querySelector('img')).toBeNull()
  })

  it('shows the initials while nothing else exists', () => {
    const { container } = render(<StaffAvatar decorative name="Anita Gurung" staffId="anita" />)
    expect(container.querySelector('[data-initials="AG"]')).not.toBeNull()
  })
})

describe('staff rows pass the photo', () => {
  it('the person cell shows the staff record’s photo', () => {
    const [row] = roster([staff({ staffId: STAFF, firstName: 'Anita', lastSurname: 'Gurung', photoUrl: PHOTO })]).rows
    const { container } = render(<PersonCell row={row} />)
    expect(imgOf(container, ROW_PHOTO)).not.toBeNull()
  })

  it('the Leave place’s rows show the photo they are given', () => {
    const row = { leave: leave({ leaveId: 'l1', staffId: STAFF, staffName: 'Anita Gurung' }), state: 'away' as const, days: 1 }
    const { container } = render(<StaffLeaveRow row={row} photoUrl={PHOTO} sub="Sick" />)
    expect(imgOf(container, ROW_PHOTO)).not.toBeNull()
  })
})
