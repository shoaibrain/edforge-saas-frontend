/**
 * S1-10, FR-3: sign-out could not send every save, so the shell names what is
 * left by its kind (attendance, by its classroom, from the waiting-saves
 * sources) and signs out only when told to. en and ne, Nepali digits under ne.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { i18n, initI18n } from '@edforge/i18n'
import { notifyWaitingSaves, registerWaitingSource, type WaitingSave } from '@edforge/config/waiting-saves'

const state = vi.hoisted(() => ({ unsentOnSignOut: null as number | null, cancelSignOut: vi.fn(), logout: vi.fn() }))
vi.mock('../../../stores/auth.store', () => ({
  useAuthStore: (selector: (s: unknown) => unknown) => selector(state),
}))

import { SignOutGuard } from '../SignOutGuard'

let saves: WaitingSave[] = []
let off: () => void = () => {}

const attendance = (id: string, label?: string, status: WaitingSave['status'] = 'waiting'): WaitingSave => ({
  id,
  source: 'sign-out-test',
  kind: 'StudentSectionAttendanceEvent',
  status,
  rows: 30,
  ...(label && { label }),
})

function waiting(...items: WaitingSave[]) {
  saves = items
  state.unsentOnSignOut = items.filter((s) => s.status !== 'sent').length
  notifyWaitingSaves()
}

beforeEach(async () => {
  localStorage.clear()
  await initI18n().changeLanguage('en')
  off = registerWaitingSource('sign-out-test', () => saves)
})

afterEach(async () => {
  cleanup()
  off()
  saves = []
  state.unsentOnSignOut = null
  vi.clearAllMocks()
  await i18n.changeLanguage('en')
})

describe('SignOutGuard', () => {
  it('shows nothing when everything went', () => {
    const { container } = render(<SignOutGuard />)
    expect(container).toBeEmptyDOMElement()
  })

  it('names the one classroom whose attendance waits; staying keeps the session, signing out anyway signs out', async () => {
    waiting(attendance('a', 'Grade 6 A'))
    render(<SignOutGuard />)
    expect(await screen.findByRole('dialog', { name: 'Attendance for Grade 6 A is waiting to send. Sign out anyway?' })).toBeInTheDocument()
    expect(screen.getByText('Signing out removes them from this device.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Stay signed in' }))
    expect(state.cancelSignOut).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Sign out anyway' }))
    expect(state.logout).toHaveBeenCalledTimes(1)
  })

  it('counts several classrooms and lists them, a parked save among them', async () => {
    waiting(attendance('a', 'Grade 6 A'), attendance('b', 'Grade 7 B', 'parked'), attendance('c', 'Grade 6 A', 'sent'))
    render(<SignOutGuard />)
    expect(await screen.findByText('Attendance for 2 classes is waiting to send. Sign out anyway?')).toBeInTheDocument()
    expect(screen.getByText('Grade 6 A and Grade 7 B. Signing out removes them from this device.')).toBeInTheDocument()
  })

  it('without a classroom name it counts the class', async () => {
    waiting(attendance('a'))
    render(<SignOutGuard />)
    expect(await screen.findByText('Attendance for 1 class is waiting to send. Sign out anyway?')).toBeInTheDocument()
  })

  it('another kind of save is counted as a save, and the attendance among them still named', async () => {
    waiting(attendance('a', 'Grade 6 A'), { id: 'p', source: 'sign-out-test', kind: 'Payment', status: 'waiting' })
    render(<SignOutGuard />)
    expect(await screen.findByText('2 saves are waiting to send. Sign out anyway?')).toBeInTheDocument()
    expect(screen.getByText('Attendance for Grade 6 A. Signing out removes them from this device.')).toBeInTheDocument()
  })

  it('a save no source lists yet is still counted', async () => {
    waiting(attendance('a', 'Grade 6 A'))
    state.unsentOnSignOut = 2
    render(<SignOutGuard />)
    expect(await screen.findByText('2 saves are waiting to send. Sign out anyway?')).toBeInTheDocument()
  })

  it('asks in Nepali, naming the classroom, with Nepali digits for a count', async () => {
    await i18n.changeLanguage('ne')
    waiting(attendance('a', 'कक्षा ६ क'))
    const { unmount } = render(<SignOutGuard />)
    expect(await screen.findByText('कक्षा ६ क को हाजिरी पठाउन बाँकी छ। जे भए पनि साइन आउट गर्ने?')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'जे भए पनि साइन आउट गर्नुहोस्' })).toBeInTheDocument()
    unmount()

    waiting(attendance('a'), attendance('b'), attendance('c'))
    render(<SignOutGuard />)
    expect(await screen.findByText('३ कक्षाको हाजिरी पठाउन बाँकी छ। जे भए पनि साइन आउट गर्ने?')).toBeInTheDocument()
  })
})
