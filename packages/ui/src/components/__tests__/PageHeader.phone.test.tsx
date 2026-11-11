/**
 * PageHeader on phones (<640px): pagebar/greeting actions collapse to one
 * row — the primary action stays a button, every other action moves behind
 * a "⋯" button that opens a bottom-sheet action list.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react'
import { PageHeader, splitPhoneActions } from '../layout/PageHeader'
import { installMatchMedia } from '../data-table/__tests__/matchMedia'

const onImport = vi.fn()
const onReports = vi.fn()
const onEnroll = vi.fn()
const ACTIONS = [
  { label: 'Import IEMIS', onClick: onImport },
  { label: 'Govt. Reports', onClick: onReports, disabled: true },
  { label: 'Enroll student', primary: true, onClick: onEnroll },
]

describe('splitPhoneActions', () => {
  it('keeps the last primary visible and overflows the rest', () => {
    const { visible, overflow } = splitPhoneActions(ACTIONS)
    expect(visible?.label).toBe('Enroll student')
    expect(overflow.map((a) => a.label)).toEqual(['Import IEMIS', 'Govt. Reports'])
  })
  it('shows a lone action directly and overflows everything without a primary', () => {
    expect(splitPhoneActions([ACTIONS[0]])).toEqual({ visible: ACTIONS[0], overflow: [] })
    const none = splitPhoneActions(ACTIONS.slice(0, 2))
    expect(none.visible).toBeUndefined()
    expect(none.overflow).toHaveLength(2)
  })
})

describe('PageHeader pagebar — phone', () => {
  beforeEach(() => {
    installMatchMedia(375)
    vi.clearAllMocks()
  })

  it('shows the primary inline and the rest in a "More actions" sheet', async () => {
    render(<PageHeader mode="pagebar" attention={<span>All clear</span>} actions={ACTIONS} />)
    expect(screen.getByText('All clear')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Enroll student' }))
    expect(onEnroll).toHaveBeenCalledTimes(1)
    // Secondaries are not inline.
    expect(screen.queryByRole('button', { name: 'Import IEMIS' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'More actions' }))
    const sheet = screen.getByRole('dialog', { name: 'More actions' })
    expect(within(sheet).getByRole('button', { name: 'Govt. Reports' })).toHaveProperty('disabled', true)
    fireEvent.click(within(sheet).getByRole('button', { name: 'Import IEMIS' }))
    expect(onImport).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'More actions' })).toBeNull())
  })

  it('uses a localized label for the overflow button and sheet', () => {
    render(<PageHeader mode="pagebar" actions={ACTIONS} moreActionsLabel="थप कार्यहरू" />)
    fireEvent.click(screen.getByRole('button', { name: 'थप कार्यहरू' }))
    expect(screen.getByRole('dialog', { name: 'थप कार्यहरू' })).toBeTruthy()
  })

  it('has no overflow button when there is only one action', () => {
    render(<PageHeader mode="pagebar" actions={[ACTIONS[2]]} />)
    expect(screen.getByRole('button', { name: 'Enroll student' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'More actions' })).toBeNull()
  })

  it('applies to greeting mode too', () => {
    render(<PageHeader mode="greeting" greeting="Good morning" actions={ACTIONS} />)
    expect(screen.getByRole('button', { name: 'More actions' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Import IEMIS' })).toBeNull()
  })

  it('renders every action inline on desktop', () => {
    installMatchMedia(1280)
    render(<PageHeader mode="pagebar" actions={ACTIONS} />)
    expect(screen.getByRole('button', { name: 'Import IEMIS' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'More actions' })).toBeNull()
  })
})
