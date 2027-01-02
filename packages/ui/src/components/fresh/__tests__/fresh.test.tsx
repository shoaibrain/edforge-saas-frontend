import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'
import { I18N_RESOURCES } from '@edforge/i18n/resources'
import { notifyWaitingSaves, registerWaitingSource, type WaitingSave } from '@edforge/config/waiting-saves'
import { FreshLine } from '../FreshLine'
import { freshTime } from '../fresh-text'
import { WaitingNote } from '../WaitingNote'

const reduce = vi.hoisted(() => ({ on: false }))
vi.mock('framer-motion', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useReducedMotion: () => reduce.on,
}))

const TZ = 'Asia/Kathmandu'
// 10:48 AM in Kathmandu (UTC+5:45).
const AT = Date.parse('2026-12-16T05:03:00Z')
const i18n = initI18n()

function setOnline(online: boolean) {
  Object.defineProperty(window.navigator, 'onLine', { value: online, configurable: true })
  window.dispatchEvent(new Event(online ? 'online' : 'offline'))
}

beforeAll(async () => {
  await i18n.changeLanguage('en')
})
beforeEach(() => {
  Object.defineProperty(window.navigator, 'onLine', { value: true, configurable: true })
})
afterEach(async () => {
  cleanup()
  vi.useRealTimers()
  reduce.on = false
  await i18n.changeLanguage('en')
})

describe('FreshLine (FR-1, TD-5)', () => {
  it('reads "As of 10:48 AM" on the school clock, 12-hour', () => {
    vi.useFakeTimers({ now: AT + 5 * 60_000 })
    render(<FreshLine asOf={AT} timeZone={TZ} />)
    expect(screen.getByText('As of 10:48 AM')).toBeInTheDocument()
  })

  it('reads "Just now" within the minute, then the time', async () => {
    vi.useFakeTimers({ now: AT + 10_000 })
    render(<FreshLine asOf={AT} timeZone={TZ} />)
    expect(screen.getByText('Just now')).toBeInTheDocument()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(screen.getByText('As of 10:48 AM')).toBeInTheDocument()
  })

  it('is never earlier than the newest row the block shows', () => {
    vi.useFakeTimers({ now: AT + 60 * 60_000 })
    const newer = AT + 4 * 60_000 // 10:52 AM
    render(<FreshLine asOf={AT} newest={[AT - 60_000, new Date(newer).toISOString(), null]} timeZone={TZ} />)
    expect(screen.getByText('As of 10:52 AM')).toBeInTheDocument()
    expect(freshTime(AT, [newer, undefined])).toBe(newer)
    expect(freshTime(newer, AT)).toBe(newer)
    expect(freshTime(null, null)).toBeNull()
  })

  it('keeps the time offline and says so, with the saves waiting to send', () => {
    vi.useFakeTimers({ now: AT + 10_000 })
    const items: WaitingSave[] = [1, 2, 3].map((n) => ({ id: `w${n}`, source: 'fresh-test', kind: 'Payment', status: 'waiting' }))
    const off = registerWaitingSource('fresh-test', () => items)
    render(<FreshLine asOf={AT} timeZone={TZ} />)
    expect(screen.getByText('Just now · 3 waiting to send')).toBeInTheDocument()
    act(() => setOnline(false))
    expect(screen.getByText('As of 10:48 AM · offline · 3 waiting to send')).toBeInTheDocument()
    act(() => {
      items.splice(0, 3)
      notifyWaitingSaves()
    })
    expect(screen.getByText('As of 10:48 AM · offline')).toBeInTheDocument()
    act(() => setOnline(true))
    off()
  })

  it('opens the offline banner with no internet, and stays plain online', () => {
    vi.useFakeTimers({ now: AT + 5 * 60_000 })
    render(<FreshLine asOf={AT} timeZone={TZ} waiting={0} banner note="changes save on this phone" />)
    expect(screen.getByText('As of 10:48 AM · changes save on this phone')).toBeInTheDocument()
    act(() => setOnline(false))
    expect(screen.getByText('No internet · as of 10:48 AM · changes save on this phone')).toBeInTheDocument()
    act(() => setOnline(true))
  })

  it('speaks Nepali with Nepali digits', async () => {
    vi.useFakeTimers({ now: AT + 5 * 60_000 })
    await act(async () => {
      await i18n.changeLanguage('ne')
    })
    render(<FreshLine asOf={AT} timeZone={TZ} offline waiting={3} />)
    const text = screen.getByRole('paragraph').textContent ?? ''
    expect(text).toContain('बिहान १०:४८ सम्म')
    expect(text).toContain('अफलाइन')
    expect(text).toContain('३ पठाउन बाँकी')
  })

  it('shows nothing when it does not know when the figures were read', () => {
    const { container } = render(<FreshLine asOf={null} />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('WaitingNote (FR-2)', () => {
  it('says the save is kept on this phone and sends when online', () => {
    render(<WaitingNote save={{ status: 'waiting' }} offline />)
    expect(screen.getByRole('status')).toHaveTextContent('Saved on this phone · sends when online')
  })

  it('says it is sending while online', () => {
    render(<WaitingNote save={{ status: 'sending' }} />)
    expect(screen.getByRole('status')).toHaveTextContent('Saved on this phone · sending')
  })

  it('reads "Sent 10:52 AM" when the server has it', () => {
    render(<WaitingNote save={{ status: 'sent', sentAt: AT + 4 * 60_000 }} timeZone={TZ} />)
    expect(screen.getByRole('status')).toHaveTextContent('Sent 10:52 AM')
  })

  it('a parked save says why, and offers Send again and Discard by keyboard', async () => {
    const onRetry = vi.fn()
    const onDiscard = vi.fn()
    render(<WaitingNote save={{ status: 'parked', reason: { status: 409, code: 'IDEMPOTENCY_CONFLICT' } }} onRetry={onRetry} onDiscard={onDiscard} />)
    expect(screen.getByRole('status')).toHaveTextContent('Not sent: it changed after it was first sent')
    const user = userEvent.setup()
    await user.tab()
    expect(screen.getByRole('button', { name: 'Send again' })).toHaveFocus()
    await user.keyboard('{Enter}')
    await user.tab()
    await user.keyboard(' ')
    expect(onRetry).toHaveBeenCalledTimes(1)
    expect(onDiscard).toHaveBeenCalledTimes(1)
  })

  it.each([
    [{ status: 409, code: 'IDEMPOTENCY_CONFLICT', message: 'Same mutationId, different marks' }, 'Not sent: it changed after it was first sent', 'पठाइएन: पहिलो पटक पठाएपछि यो बदलियो'],
    [{ code: 'ATTENDANCE_VERSION_CONFLICT', message: 'This mark changed since you loaded it. Refresh and try again.', rows: [{ id: 's2', code: 'ATTENDANCE_VERSION_CONFLICT', currentVersion: 4 }] }, 'Not sent: someone changed it after you opened it', 'पठाइएन: तपाईंले खोलेपछि कसैले यो बदल्नुभयो'],
    [{ status: 409, code: 'SECTION_CLOSED', message: 'This classroom is closed; reopen it to make changes.' }, 'Not sent: the class is closed', 'पठाइएन: कक्षा बन्द छ'],
    [{ code: 'ATTENDANCE_STUDENT_NOT_ON_ROSTER', message: 'A student was not in this classroom on 2026-12-16.' }, "Not sent: a student wasn't in this class that day", 'पठाइएन: एक विद्यार्थी त्यो दिन यो कक्षामा थिएनन्'],
    [{ status: 403, message: 'Forbidden resource' }, 'Not sent: you can no longer save this', 'पठाइएन: अब तपाईं यो सुरक्षित गर्न सक्नुहुन्न'],
    [{ status: 404, message: 'Cannot POST /academics/section-attendance/bulk' }, "Not sent: it's no longer there", 'पठाइएन: यो अब छैन'],
    [{ status: 400, code: 'VALIDATION_ERROR', message: 'records.0.status must be one of present, absent' }, 'Not sent: the school’s server did not accept it', 'पठाइएन: विद्यालयको सर्भरले स्वीकार गरेन'],
  ])('a parked line says why in our words, never the server message (%o)', async (reason, en, ne) => {
    const { unmount } = render(<WaitingNote save={{ status: 'parked', reason }} />)
    expect(screen.getByRole('status')).toHaveTextContent(en)
    expect(screen.getByRole('status')).not.toHaveTextContent(reason.message)
    unmount()
    await act(() => i18n.changeLanguage('ne'))
    render(<WaitingNote save={{ status: 'parked', reason }} />)
    const line = screen.getByRole('status')
    expect(line).toHaveTextContent(ne)
    expect(line).not.toHaveTextContent(reason.message)
  })

  it('names the refused rows of a bulk save', () => {
    render(<WaitingNote save={{ status: 'parked', reason: { rows: [{ id: 's1' }, { id: 's2' }] } }} />)
    expect(screen.getByRole('status')).toHaveTextContent('Not sent: 2 rows were not accepted')
  })

  it('with Reduce Motion the line leaves at once', () => {
    reduce.on = true
    const { rerender } = render(<WaitingNote save={{ status: 'sent', sentAt: AT }} timeZone={TZ} />)
    expect(screen.getByRole('status')).toHaveTextContent('Sent')
    rerender(<WaitingNote save={undefined} />)
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })
})

describe('copy exists in both languages', () => {
  it('every fresh.* key has en and ne', () => {
    const keys = (o: object, p = ''): string[] =>
      Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${p}${k}.`) : [`${p}${k}`]))
    const en = keys((I18N_RESOURCES.en.common as Record<string, object>).fresh)
    const ne = keys((I18N_RESOURCES.ne.common as Record<string, object>).fresh)
    expect(en.length).toBeGreaterThan(10)
    expect(ne).toEqual(en)
  })
})
