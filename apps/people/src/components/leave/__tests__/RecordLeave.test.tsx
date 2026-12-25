/**
 * Record leave (desktop board panel): who can be picked, the type it starts
 * on, the optional Why, and where focus lands when the panel opens.
 */
import '@testing-library/jest-dom/vitest'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen, within, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'
import type * as People from '../../../lib/people'
import { roster, staff } from '../../../routes/phone/__tests__/phone'
import { RecordLeave } from '../RecordLeave'

const h = vi.hoisted(() => ({ offered: null as null | string[] }))
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: null }) }))
vi.mock('../../../lib/people', async () => {
  const real = await vi.importActual<typeof People>('../../../lib/people')
  return { ...real, offeredLeaveTypes: (a: string | null) => (h.offered ?? real.offeredLeaveTypes(a)) as never }
})

const people = roster([
  staff({ staffId: 'anita', firstName: 'Anita', lastSurname: 'Gurung' }),
  staff({ staffId: 'sita', firstName: 'Sita', lastSurname: 'Thapa', employmentStatus: 'suspended' }),
]).rows

function open(props: Partial<Parameters<typeof RecordLeave>[0]> = {}) {
  const onSave = vi.fn()
  render(<RecordLeave people={people} busy={false} onClose={vi.fn()} onSave={onSave} defaultDay="2026-12-01" {...props} />)
  return onSave
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

describe('RecordLeave', () => {
  it('leaves suspended staff out of Who (F-05)', async () => {
    h.offered = null
    const user = userEvent.setup()
    open()
    await user.click(screen.getByRole('combobox', { name: /Who/ }))
    const list = await screen.findByRole('listbox')
    expect(within(list).getByRole('option', { name: 'Anita Gurung' })).toBeInTheDocument()
    expect(within(list).queryByRole('option', { name: 'Sita Thapa' })).not.toBeInTheDocument()
  })

  it('starts on a type the school offers, and saves that type (F-04)', async () => {
    h.offered = ['annual', 'personal']
    const user = userEvent.setup()
    const onSave = open({ defaultStaffId: 'anita' })
    const types = screen.getByRole('radiogroup', { name: 'Leave' })
    expect(within(types).getByRole('radio', { checked: true })).toHaveTextContent('Annual')
    await user.click(screen.getByRole('button', { name: 'Record and approve' }))
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ staffId: 'anita', leaveType: 'annual' }))
  })

  it('marks Why as optional (F-08)', async () => {
    h.offered = null
    open()
    // The panel settles after it mounts.
    await act(async () => {})
    expect(screen.getByText('Why').closest('label')).toHaveTextContent('Why optional')
  })

  it('puts focus on Who when it opens, or on the picked type when Who is already set', () => {
    h.offered = null
    const { unmount } = render(<RecordLeave people={people} busy={false} onClose={vi.fn()} onSave={vi.fn()} />)
    expect(screen.getByRole('combobox', { name: /Who/ })).toHaveFocus()
    unmount()
    open({ defaultStaffId: 'anita' })
    expect(within(screen.getByRole('radiogroup', { name: 'Leave' })).getByRole('radio', { checked: true })).toHaveFocus()
  })
})
