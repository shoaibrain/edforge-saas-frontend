import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { initI18n } from '@edforge/i18n'
import { getPhoneChrome } from '@edforge/config/phone-chrome'
import { resetViewport, setDesktop, setPhone, setTablet } from '../../../../../../../test-utils/phone'
import { DecideFoot, DecideNotice, DecidePanel, DecideWho, QueueMonth, QueueRow, QueueSection, QueueSplit, type QueueFace } from '..'

const angelina: QueueFace = { id: 's05', name: 'Angelina Turner' }
const richard: QueueFace = { id: 's12', name: 'Richard Brennan' }

beforeAll(async () => {
  await initI18n()
})
afterEach(() => resetViewport())

function Waiting({ onSelect = () => undefined, more }: { onSelect?: (id: string) => void; more?: () => void }) {
  return (
    <QueueSection title="Waiting for you" count={2} more={more ? { label: '8 more', onPress: more } : undefined}>
      <QueueRow face={angelina} title="Angelina Turner" sub="Personal · Feb 12 to 16 · 2 days" asked="Asked 2 days ago" selected href="#s05" onSelect={() => onSelect('s05')} />
      <QueueRow face={richard} title="Richard Brennan" sub="Annual · Feb 17 to 18 · 2 days" asked="Asked yesterday" href="#s12" onSelect={() => onSelect('s12')} />
    </QueueSection>
  )
}

describe('Queue layout', () => {
  it('lists what waits under its heading and count, and opens a row', () => {
    setDesktop()
    const onSelect = vi.fn()
    const more = vi.fn()
    render(<Waiting onSelect={onSelect} more={more} />)
    const section = screen.getByRole('region', { name: /Waiting for you/ })
    expect(within(section).getByRole('heading', { level: 2 }).textContent).toBe('Waiting for you 2')
    const open = within(section).getByRole('link', { name: /Angelina Turner/ })
    expect(open.getAttribute('aria-current')).toBe('true')
    fireEvent.click(within(section).getByRole('link', { name: /Richard Brennan/ }))
    expect(onSelect).toHaveBeenCalledWith('s12')
    fireEvent.click(within(section).getByRole('button', { name: '8 more' }))
    expect(more).toHaveBeenCalled()
  })

  it('puts the board beside the list on desktop and leaves it out on a phone', () => {
    setDesktop()
    const { unmount } = render(<QueueSplit list={<p>list</p>} board={<p>board</p>} />)
    expect(screen.getByText('board')).toBeTruthy()
    unmount()
    setPhone()
    render(<QueueSplit list={<p>list</p>} board={<p>board</p>} />)
    expect(screen.getByText('list')).toBeTruthy()
    expect(screen.queryByText('board')).toBeNull()
  })

  it('draws asking names outlined and the school closed on its days', () => {
    setDesktop()
    const days = Array.from({ length: 7 }, (_, i) => ({
      key: `2027-02-${7 + i}`,
      day: 7 + i,
      label: `February ${7 + i}`,
      today: i === 3,
      closed: i === 0 || i === 6 ? 'Closed' : undefined,
      items: i === 5 ? [{ id: 'a', label: 'Angelina · asks', asking: true }] : i === 3 ? [{ id: 'r', label: 'Ryan' }] : undefined,
    }))
    render(<QueueMonth label="February 2027" weekdays={['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']} days={days} footnote="Outlined names are asking." />)
    const grid = screen.getByRole('grid', { name: 'February 2027' })
    expect(within(grid).getAllByRole('columnheader')).toHaveLength(7)
    expect(within(grid).getAllByText('Closed')).toHaveLength(2)
    expect(within(grid).getByRole('gridcell', { name: 'February 12' }).textContent).toContain('Angelina · asks')
  })

  it('opens the request beside the queue, says what Approve does, and closes on Esc', () => {
    setDesktop()
    const onClose = vi.fn()
    const approve = vi.fn()
    render(
      <DecidePanel
        open
        onClose={onClose}
        title="Leave request"
        label="Leave request from Angelina Turner"
        closeLabel="Close"
        foot={
          <DecideFoot
            summary={<>Approving tells Angelina and the 2 cover teachers. <b>Her 6 A timetable updates.</b></>}
            decline={{ label: 'Turn down', onPress: () => undefined }}
            approve={{ label: 'Approve 2 days', onPress: approve }}
          />
        }
      >
        <DecideNotice>Couldn’t approve just now. Nothing changed.</DecideNotice>
        <DecideWho face={angelina} name="Angelina Turner" meta="Teacher · English · asked 2 days ago" />
      </DecidePanel>,
    )
    const panel = screen.getByRole('dialog', { name: 'Leave request from Angelina Turner' })
    expect(within(panel).getByRole('alert').textContent).toContain('Nothing changed')
    expect(within(panel).getByText(/Her 6 A timetable updates/)).toBeTruthy()
    fireEvent.click(within(panel).getByRole('button', { name: 'Approve 2 days' }))
    expect(approve).toHaveBeenCalled()
    fireEvent.keyDown(panel, { key: 'Escape' })
    expect(onClose).toHaveBeenCalled()
  })

  it('open from the start, Esc gives focus back to the open row', () => {
    setDesktop()
    function Page() {
      const [open, setOpen] = useState<string | null>('s05')
      return (
        <>
          <QueueSection title="Waiting for you" count={2}>
            <QueueRow face={angelina} title="Angelina Turner" selected={open === 's05'} href="#s05" onSelect={() => setOpen('s05')} />
            <QueueRow face={richard} title="Richard Brennan" selected={open === 's12'} href="#s12" onSelect={() => setOpen('s12')} />
          </QueueSection>
          <DecidePanel open={open !== null} onClose={() => setOpen(null)} title="Leave request" label="Leave request" closeLabel="Close">
            <p>{open}</p>
          </DecidePanel>
        </>
      )
    }
    render(<Page />)
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement?.textContent).toContain('Angelina Turner')
  })

  it('on a tablet the dock hides while the panel and its scrim are up', async () => {
    setTablet()
    const { rerender } = render(<DecidePanel open onClose={() => undefined} title="Leave request" label="Leave request" closeLabel="Close"><p>x</p></DecidePanel>)
    expect(getPhoneChrome()?.hideTabBar).toBe(true)
    rerender(<DecidePanel open={false} onClose={() => undefined} title="Leave request" label="Leave request" closeLabel="Close"><p>x</p></DecidePanel>)
    expect(getPhoneChrome()).toBeNull()
    await act(async () => {})
  })

  it('shows who decides, and no buttons, to a role that only reads', async () => {
    setTablet()
    render(
      <DecidePanel open onClose={() => undefined} title="Leave request" label="Leave request from Angelina Turner" closeLabel="Close" foot={<DecideFoot summary={<>Waiting for <b>Margaret Whitfield</b>, the principal, to decide.</>} />}>
        <DecideWho face={angelina} name="Angelina Turner" />
      </DecidePanel>,
    )
    const panel = screen.getByRole('dialog')
    expect(within(panel).getByText(/Margaret Whitfield/)).toBeTruthy()
    expect(within(panel).queryByRole('button', { name: /Approve|Turn down/ })).toBeNull()
    await act(async () => {})
  })

  it('refuses a second tap while the decision saves, and says offline where it waits', () => {
    setDesktop()
    const approve = vi.fn()
    render(
      <DecideFoot
        busy
        offline="No internet · saves on this phone, sends when online"
        summary="Approving tells Angelina."
        decline={{ label: 'Turn down', onPress: () => undefined }}
        approve={{ label: 'Approve 2 days', onPress: approve }}
      />,
    )
    const button = screen.getByRole('button', { name: 'Approve 2 days' })
    expect(button.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(button)
    expect(approve).not.toHaveBeenCalled()
    expect((screen.getByRole('button', { name: 'Turn down' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(/saves on this phone/)).toBeTruthy()
  })
})
