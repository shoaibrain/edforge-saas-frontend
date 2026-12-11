import { useState } from 'react'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { axeViolations } from '../../../__tests__/axe'
import { BellRibbon, type BellBlock, type BellRibbonProps } from '..'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

const shift: BellBlock[] = [
  { id: 'p1', name: 'Period 1', startTime: '06:00', endTime: '06:40', periodType: 'class' },
  { id: 'p2', name: 'Period 2', startTime: '06:40', endTime: '07:20', periodType: 'class' },
  { id: 'br', name: 'Break', startTime: '07:20', endTime: '07:50', periodType: 'lunch' },
  { id: 'p3', name: 'Period 3', startTime: '07:50', endTime: '08:35', periodType: 'class' },
]

function Editor(props: Partial<BellRibbonProps> & { spy?: (b: BellBlock[]) => void }) {
  const [blocks, setBlocks] = useState(shift)
  return (
    <BellRibbon
      mode="edit"
      dayStart="06:00"
      dayEnd="08:35"
      {...props}
      blocks={blocks}
      onChange={(next) => {
        setBlocks(next)
        props.spy?.(next)
      }}
    />
  )
}

describe('BellRibbon', () => {
  it('reads each block with its times and length, sized by minutes', async () => {
    const { container } = render(<BellRibbon blocks={shift} now="06:50" />)
    expect(screen.getByRole('list', { name: 'Bell times' })).toBeInTheDocument()
    const p3 = screen.getByRole('group', { name: 'Period 3, 7:50 to 8:35, 45 minutes' })
    expect(p3.parentElement).toHaveStyle({ left: `${((110 / 155) * 100).toFixed(3)}%`, width: `${((45 / 155) * 100).toFixed(3)}%` })
    expect(screen.getByRole('group', { name: 'Break, 7:20 to 7:50, 30 minutes' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Now 6:50' })).toHaveStyle({ left: `${((50 / 155) * 100).toFixed(3)}%` })
    expect(await axeViolations(container)).toEqual([])
  })

  it('draws a vertical column with the now line and the overlap band', async () => {
    const { container } = render(
      <BellRibbon
        blocks={shift}
        orientation="vertical"
        now="07:00"
        dayStart="06:00"
        dayEnd="09:00"
        overlap={{ start: '08:00', end: '08:30', label: 'Both shifts are in' }}
        onSelect={() => {}}
      />,
    )
    expect(container.firstElementChild).toHaveStyle({ height: '180px' })
    expect(screen.getByRole('img', { name: 'Now 7:00' })).toHaveStyle({ top: `${((60 / 180) * 100).toFixed(3)}%` })
    expect(screen.getByRole('img', { name: 'Both shifts are in' })).toHaveStyle({ top: `${((120 / 180) * 100).toFixed(3)}%` })
    expect(screen.getByRole('button', { name: 'Period 2, 6:40 to 7:20, 40 minutes' })).toBeInTheDocument()
    expect(await axeViolations(container)).toEqual([])
  })

  it('moves the boundary after a block with the arrow keys, by one step', () => {
    const spy = vi.fn()
    render(<Editor spy={spy} />)
    const p1 = screen.getByRole('button', { name: /^Period 1,/ })
    p1.focus()
    fireEvent.keyDown(p1, { key: 'ArrowRight' })
    expect(spy).toHaveBeenLastCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ id: 'p1', endTime: '06:45' }),
        expect.objectContaining({ id: 'p2', startTime: '06:45', endTime: '07:20' }),
      ]),
    )
    expect(screen.getByRole('button', { name: 'Period 1, 6:00 to 6:45, 45 minutes' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.keyDown(screen.getByRole('button', { name: /^Period 1,/ }), { key: 'ArrowLeft' })
    expect(screen.getByRole('button', { name: 'Period 1, 6:00 to 6:40, 40 minutes' })).toBeInTheDocument()
  })

  it('uses up and down when vertical', () => {
    const spy = vi.fn()
    render(<Editor spy={spy} orientation="vertical" />)
    fireEvent.keyDown(screen.getByRole('button', { name: /^Period 2,/ }), { key: 'ArrowDown' })
    expect(spy.mock.calls[0]![0][1]).toMatchObject({ endTime: '07:25' })
    fireEvent.keyDown(screen.getByRole('button', { name: /^Period 2,/ }), { key: 'ArrowRight' })
    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('selects a block with Enter and changes its length with the stepper, later blocks shifting', async () => {
    const { container } = render(<Editor />)
    fireEvent.click(screen.getByRole('button', { name: /^Period 2,/ }))
    expect(screen.getByText('Period 2 · 6:40 – 7:20')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Length of Period 2' })).toHaveTextContent('40 min')
    expect(screen.getByRole('status')).toHaveTextContent('3 periods and 1 break fill 6:00 to 8:35 exactly')

    fireEvent.click(screen.getByRole('button', { name: '5 minutes longer' }))
    expect(screen.getByRole('group', { name: 'Length of Period 2' })).toHaveTextContent('45 min')
    expect(screen.getByRole('button', { name: 'Period 3, 7:55 to 8:40, 45 minutes' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Ends at 8:40, 5 min after 8:35')

    fireEvent.click(screen.getByRole('button', { name: '5 minutes shorter' }))
    fireEvent.click(screen.getByRole('button', { name: '5 minutes shorter' }))
    expect(screen.getByRole('status')).toHaveTextContent('Ends at 8:30, 5 min before 8:35')
    expect(await axeViolations(container)).toEqual([])
  })

  it('applies a preset and marks the matching one', () => {
    const preset = shift.map((b) => ({ ...b }))
    const other = [{ id: 'x', name: 'Period 1', startTime: '06:00', endTime: '08:35', periodType: 'class' }]
    render(
      <Editor
        presets={[
          { id: 'a', label: 'Three periods and a break', blocks: preset },
          { id: 'b', label: 'One long period', blocks: other },
        ]}
      />,
    )
    expect(screen.getByRole('button', { name: 'Three periods and a break' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'One long period' }))
    expect(screen.getByRole('button', { name: 'One long period' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('status')).toHaveTextContent('1 period fill 6:00 to 8:35 exactly')
  })

  it('names overlaps and gaps in the fit check', () => {
    const messy: BellBlock[] = [
      { id: 'a', name: 'Period 1', startTime: '06:00', endTime: '06:50', periodType: 'class' },
      { id: 'b', name: 'Period 2', startTime: '06:45', endTime: '07:20', periodType: 'class' },
      { id: 'c', name: 'Period 3', startTime: '07:30', endTime: '08:35', periodType: 'class' },
    ]
    render(<BellRibbon blocks={messy} mode="edit" dayStart="06:00" dayEnd="08:35" />)
    expect(screen.getByRole('status')).toHaveTextContent('Period 1 and Period 2 overlap by 5 min')
    expect(screen.getByRole('status')).toHaveTextContent('10 min gap between Period 2 and Period 3')
  })

  it('drags a handle, snapped to the step', () => {
    const spy = vi.fn()
    render(<Editor spy={spy} />)
    const track = screen.getByRole('list').parentElement!
    track.getBoundingClientRect = () => ({ left: 0, top: 0, width: 155, height: 64, right: 155, bottom: 64, x: 0, y: 0, toJSON: () => ({}) })
    fireEvent.pointerDown(screen.getAllByTestId('bell-handle')[0]!, { pointerId: 1, clientX: 40 })
    fireEvent.pointerMove(window, { clientX: 52 })
    fireEvent.pointerUp(window)
    expect(spy.mock.calls[0]![0][0]).toMatchObject({ endTime: '06:50' })
    expect(spy.mock.calls[0]![0][1]).toMatchObject({ startTime: '06:50' })
  })
})
