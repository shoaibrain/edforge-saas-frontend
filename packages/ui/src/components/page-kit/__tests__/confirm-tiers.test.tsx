/// <reference types="@testing-library/jest-dom/vitest" />
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { CalendarDays, ShieldCheck } from 'lucide-react'
import { initI18n } from '@edforge/i18n'
import { ConfirmSheet, type ConfirmSheetProps } from '../ConfirmSheet'
import { useConfirm, type ConfirmOptions } from '../use-confirm'
import { expectAccessible } from './a11y-check'

vi.mock('sonner', () => {
  const fn = Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() })
  return { toast: fn }
})

const setPhone = (phone: boolean) =>
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({ matches: phone && query.includes('max-width: 767px'), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as MediaQueryList,
  )

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

afterEach(() => vi.restoreAllMocks())

const impact: ConfirmSheetProps['impact'] = [
  { id: 'periods', icon: CalendarDays, tone: 'violet', title: '6 timetable periods follow it', detail: 'Same days and times, new room' },
  { id: 'past', icon: ShieldCheck, tone: 'success', title: 'Past records stay as they were' },
]

function renderTier(tier: 2 | 3, extra: Partial<ConfirmSheetProps> = {}) {
  const onConfirm = vi.fn()
  const onCancel = vi.fn()
  const onFix = vi.fn()
  const view = render(
    <ConfirmSheet
      open
      tier={tier}
      title="Delete Room 203?"
      body="One class meets here."
      impact={impact}
      fix={{ label: 'Clear it from those dates', onFix }}
      caution="Room 203 disappears from room pickers."
      confirmLabel="Move and delete"
      confirmText={tier === 3 ? 'Room 203' : undefined}
      onConfirm={onConfirm}
      onCancel={onCancel}
      {...extra}
    />,
  )
  return { ...view, onConfirm, onCancel, onFix }
}

describe.each([
  ['desktop', false],
  ['phone', true],
] as const)('confirm tiers on %s', (_label, phone) => {
  it.each([2, 3] as const)('tier %i: an alertdialog, labelled and described, with Cancel focused', async (tier) => {
    setPhone(phone)
    const { onFix } = renderTier(tier)
    const dialog = screen.getByRole('alertdialog', { name: 'Delete Room 203?' })
    expect(dialog).toHaveAccessibleDescription(/One class meets here/)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus())
    expect(dialog).toHaveTextContent('6 timetable periods follow it')
    expect(dialog).toHaveTextContent('Room 203 disappears from room pickers.')
    fireEvent.click(screen.getByRole('button', { name: 'Clear it from those dates' }))
    expect(onFix).toHaveBeenCalled()
  })

  it.each([2, 3] as const)('tier %i: Return never confirms and Escape cancels', async (tier) => {
    setPhone(phone)
    const user = userEvent.setup()
    const { onConfirm, onCancel } = renderTier(tier)
    if (tier === 3) await user.type(screen.getByLabelText(/Type Room 203 to confirm/), 'room 203{Enter}')
    const red = screen.getByRole('button', { name: 'Move and delete' })
    expect(red).toBeEnabled()
    red.focus()
    await user.keyboard('{Enter}')
    expect(onConfirm).not.toHaveBeenCalled()
    await user.keyboard('{Escape}')
    expect(onCancel).toHaveBeenCalled()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('Return on the focused Cancel cancels', async () => {
    setPhone(phone)
    const user = userEvent.setup()
    const { onConfirm, onCancel } = renderTier(2)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus())
    await user.keyboard('{Enter}')
    expect(onCancel).toHaveBeenCalled()
    expect(onConfirm).not.toHaveBeenCalled()
  })
})

describe('tier 3', () => {
  it('stays disabled until the text matches, any case, trimmed', async () => {
    setPhone(false)
    const user = userEvent.setup()
    const { onConfirm } = renderTier(3)
    const red = screen.getByRole('button', { name: 'Move and delete' })
    const field = screen.getByLabelText(/Type Room 203 to confirm/)
    expect(red).toBeDisabled()
    await user.type(field, 'Room 20')
    expect(red).toBeDisabled()
    await user.type(field, '3  ')
    expect(red).toBeEnabled()
    fireEvent.click(red)
    expect(onConfirm).toHaveBeenCalled()
  })

  it('is accessible', async () => {
    setPhone(false)
    renderTier(3)
    await expectAccessible(screen.getByRole('alertdialog'))
  })
})

describe('tier 2', () => {
  it('is accessible on desktop and phone', async () => {
    setPhone(false)
    const desk = renderTier(2)
    await expectAccessible(screen.getByRole('alertdialog'))
    desk.unmount()
    setPhone(true)
    renderTier(2)
    await expectAccessible(screen.getByRole('alertdialog'))
  })
})

function Harness({ options, onResult }: { options: ConfirmOptions; onResult: (ok: boolean) => void }) {
  const { confirm, sheet } = useConfirm()
  return (
    <>
      <button type="button" onClick={() => void confirm(options).then(onResult)}>
        Go
      </button>
      {sheet}
    </>
  )
}

describe('useConfirm', () => {
  it('tier 1 acts, then offers Undo that runs the inverse', async () => {
    const run = vi.fn()
    const undo = vi.fn()
    const onResult = vi.fn()
    render(<Harness options={{ tier: 1, message: 'Holiday removed', run, undo }} onResult={onResult} />)
    fireEvent.click(screen.getByRole('button', { name: 'Go' }))
    await waitFor(() => expect(onResult).toHaveBeenCalledWith(true))
    expect(run).toHaveBeenCalled()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    const [message, opts] = vi.mocked(toast.success).mock.calls.at(-1) as [string, { action: { label: string; onClick: () => void } }]
    expect(message).toBe('Holiday removed')
    expect(opts.action.label).toBe('Undo')
    expect(undo).not.toHaveBeenCalled()
    act(() => opts.action.onClick())
    expect(undo).toHaveBeenCalled()
  })

  it('tier 2 resolves true on the red button and false on Cancel', async () => {
    setPhone(false)
    const onResult = vi.fn()
    render(<Harness options={{ tier: 2, title: 'Delete Room 203?', impact, confirmLabel: 'Delete room' }} onResult={onResult} />)
    fireEvent.click(screen.getByRole('button', { name: 'Go' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(onResult).toHaveBeenLastCalledWith(false))
    fireEvent.click(screen.getByRole('button', { name: 'Go' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Delete room' }))
    await waitFor(() => expect(onResult).toHaveBeenLastCalledWith(true))
  })
})
