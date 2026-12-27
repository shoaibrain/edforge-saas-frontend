import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { resetViewport, setDesktop, setPhone } from '../../../../../../../test-utils/phone'
import { LiveActions, LiveCrew, LiveHeadline, LiveLinks, LiveNotice, LiveSign, LiveSplit, LiveStops, LiveSwitch, type LiveStop } from '..'

afterEach(() => resetViewport())

const stops: LiveStop[] = [
  { key: 'a', name: 'Mill Creek bus stop', time: '7:45', state: 'done' },
  { key: 'b', name: 'Maple Avenue', time: '8:03', state: 'done' },
  { key: 'bus', name: 'On the way', state: 'bus' },
  { key: 'c', name: 'Mill Creek plaza · your stop', time: '8:12', state: 'mine' },
  { key: 'd', name: 'School', time: '8:44', state: 'next' },
]

describe('Live layout', () => {
  it('says the next stop as one word with the stops after it, and keeps two buttons', () => {
    setPhone()
    const help = vi.fn()
    render(
      <>
        <LiveSign kicker="Next stop" title="Mill Creek plaza" meta="1.3 mi · about 8:24 AM" then={['Then Cedar, 8:33 AM', 'Then Dogwood Drive, 8:44 AM']} note={{ text: 'Moving. Taps come back when the bus stops.' }} />
        <LiveActions quiet={{ label: 'Delay', onPress: () => undefined }} main={{ label: 'Help', onPress: help }} />
      </>,
    )
    expect(screen.getByText('Mill Creek plaza').closest('.ef-look-dark')).toBeTruthy()
    expect(screen.getByText('Then Dogwood Drive, 8:44 AM')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Help' }))
    expect(help).toHaveBeenCalled()
    expect(screen.getAllByRole('button')).toHaveLength(2)
  })

  it('lists the stops in order with the times, your stop in bold', () => {
    setDesktop()
    render(<LiveStops label="Stops of the morning trip" stops={stops} />)
    const list = screen.getByRole('list', { name: 'Stops of the morning trip' })
    const items = within(list).getAllByRole('listitem')
    expect(items.map((li) => li.textContent)).toEqual(['Mill Creek bus stop7:45', 'Maple Avenue8:03', 'On the way', 'Mill Creek plaza · your stop8:12', 'School8:44'])
    expect(within(items[3]).getByText('Mill Creek plaza · your stop').className).toContain('font-semibold')
  })

  it('greys the minutes when the signal is lost', () => {
    render(<LiveHeadline big="About 8 minutes" line="Last update at Maple Avenue, 8:03 AM." stale />)
    expect(screen.getByText('About 8 minutes').className).toContain('text-tertiary')
  })

  it('shows the crew with the plate, and switches children by face', () => {
    const onChange = vi.fn()
    render(
      <>
        <LiveCrew faces={[{ id: 'r', name: 'Robert Turner' }, { id: 'w', name: 'Walter Dawson' }]} title="Robert drives, Walter helps" plate="SBX 4417" rest="yellow bus" />
        <LiveSwitch
          label="Child"
          value="ethan"
          onChange={onChange}
          options={[
            { key: 'ethan', face: { id: 'e', name: 'Ethan Carter' }, label: 'Ethan · Bus 2' },
            { key: 'anna', face: { id: 'a', name: 'Anna Carter' }, label: 'Anna · Bus 1' },
          ]}
        />
      </>,
    )
    expect(screen.getByText('SBX 4417')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Ethan · Bus 2/ }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: /Anna · Bus 1/ }))
    expect(onChange).toHaveBeenCalledWith('anna')
  })

  it('stacks on a phone and can leave the side out for a driver', () => {
    setPhone()
    render(<LiveSplit main={<p>sign</p>} side={<p>stops</p>} sideOnPhone={false} />)
    expect(screen.getByText('sign')).toBeTruthy()
    expect(screen.queryByText('stops')).toBeNull()
  })

  it('opens a link row by press or address, and says an error as an alert', () => {
    setDesktop()
    const press = vi.fn()
    render(
      <>
        <LiveNotice tone="error">Couldn’t reach the bus.</LiveNotice>
        <LiveNotice>Offline. Showing 8:04 AM.</LiveNotice>
        <LiveLinks
          links={[
            { key: 'n', icon: null, title: 'Not riding', sub: 'This morning, this afternoon, or some days', onPress: press },
            { key: 'm', icon: null, title: 'Show the bus on a map', href: '/map' },
          ]}
        />
      </>,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t reach the bus.')
    expect(screen.getByRole('status')).toHaveTextContent('Offline')
    fireEvent.click(screen.getByRole('button', { name: /Not riding/ }))
    expect(press).toHaveBeenCalledOnce()
    expect(screen.getByRole('link', { name: /Show the bus on a map/ })).toHaveAttribute('href', '/map')
  })
})
