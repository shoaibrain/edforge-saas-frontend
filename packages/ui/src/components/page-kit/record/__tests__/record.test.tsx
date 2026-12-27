import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { Phone } from 'lucide-react'
import { RecordColumns, RecordGroup, RecordPageHead, RecordLoading, RecordMore, RecordRow } from '..'

describe('record kit', () => {
  it('a row that opens something has a chevron and is a link; a row that only tells is still', () => {
    const onPress = vi.fn()
    render(
      <RecordGroup heading="This term">
        <RecordRow title="Attendance" sub="Absent 3 days this term" href="/students/1/attendance" onPress={onPress} />
        <RecordRow title="Sick, his mother called" />
      </RecordGroup>,
    )
    const group = screen.getByRole('region', { name: 'This term' })
    const link = within(group).getByRole('link', { name: /Attendance/ })
    expect(link.getAttribute('href')).toBe('/students/1/attendance')
    expect(link.querySelector('svg')).not.toBeNull()
    fireEvent.click(link)
    expect(onPress).toHaveBeenCalledTimes(1)
    const still = within(group).getByText('Sick, his mother called').closest('div')!
    expect(still.className).toContain('cursor-default')
    expect(still.querySelector('svg')).toBeNull()
    expect(within(group).queryAllByRole('button')).toHaveLength(0)
  })

  it('a group is a list of its rows, and a row left out leaves no empty item', () => {
    render(
      <RecordGroup heading="Work">
        <RecordRow title="Teaches" />
        {false}
        <RecordRow title="Leave" />
      </RecordGroup>,
    )
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Teaches', 'Leave'])
  })

  it('a modified click on a row link keeps the browser behaviour', () => {
    const onPress = vi.fn()
    render(<RecordRow title="Fees" href="/fees" onPress={onPress} />)
    fireEvent.click(screen.getByRole('link'), { metaKey: true })
    expect(onPress).not.toHaveBeenCalled()
  })

  it('Needs attention tints its group and bolds its titles; quiet rows read regular', () => {
    render(
      <>
        <RecordGroup heading="Needs attention" tone="now">
          <RecordRow title="January tuition is 11 days late" sub="$4,500 · due Jan 30" subTone="warn" onPress={() => {}} />
        </RecordGroup>
        <RecordGroup heading="Record" tone="quiet">
          <RecordRow title="Details" onPress={() => {}} />
        </RecordGroup>
      </>,
    )
    const now = screen.getByRole('heading', { name: 'Needs attention' })
    expect(now.className).toContain('text-state-warning-fg')
    expect(now.nextElementSibling!.className).toContain('state-warning-mark')
    expect(screen.getByText('January tuition is 11 days late').className).toContain('font-semibold')
    expect(screen.getByText('$4,500 · due Jan 30').className).toContain('text-state-warning-fg')
    expect(screen.getByText('Details').className).toContain('font-normal')
  })

  it("a row's own job runs without opening the row", () => {
    const open = vi.fn()
    const job = vi.fn()
    render(<RecordRow title="No reason given" onPress={open} job={{ label: 'Add reason', onPress: job }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Add reason' }))
    expect(job).toHaveBeenCalledTimes(1)
    expect(open).not.toHaveBeenCalled()
  })

  it('the head names the person in an h1, groups the contact tiles and keeps the jobs out of touch', () => {
    render(
      <RecordPageHead
        name="Ethan Carter"
        context="Grade 8 B · Homeroom teacher Claire Greene"
        line="Family: Sarah Carter, mother"
        contactLabel="Contact Sarah Carter"
        contact={[{ label: 'Call', icon: <Phone />, href: 'tel:+19705550112' }]}
        actions={<button type="button">Take $4,500</button>}
      />,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Ethan Carter' })).toBeTruthy()
    const groups = screen.getAllByRole('group', { name: 'Contact Sarah Carter' })
    expect(within(groups[0]!).getByRole('link', { name: 'Call' }).getAttribute('href')).toBe('tel:+19705550112')
    expect(screen.getByRole('button', { name: 'Take $4,500' }).parentElement!.className).toContain('touch:hidden')
  })

  it('More opens a menu, arrows move, Escape closes and returns focus, the destructive item is last in danger ink', () => {
    const edit = vi.fn()
    render(
      <RecordMore
        items={[
          { label: 'Edit', onSelect: edit },
          { label: 'Print ID card', onSelect: () => {} },
          { label: 'Ethan is leaving the school', onSelect: () => {}, destructive: true },
        ]}
      />,
    )
    const circle = screen.getByRole('button', { name: 'More' })
    expect(circle.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(circle)
    expect(circle.getAttribute('aria-expanded')).toBe('true')
    const items = within(screen.getByRole('menu')).getAllByRole('menuitem')
    expect(items.map((i) => i.textContent)).toEqual(['Edit', 'Print ID card', 'Ethan is leaving the school'])
    expect(items[2]!.className).toContain('text-state-danger-fg')
    items[0]!.focus()
    fireEvent.keyDown(items[0]!, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(items[1])
    fireEvent.keyDown(items[1]!, { key: 'End' })
    expect(document.activeElement).toBe(items[2])
    fireEvent.keyDown(items[2]!, { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(circle)
    fireEvent.click(circle)
    fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: 'Edit' }))
    expect(edit).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('More takes focus when clicked, so Escape closes it where a click does not focus (Safari)', () => {
    render(<RecordMore items={[{ label: 'Edit', onSelect: () => {} }]} />)
    const circle = screen.getByRole('button', { name: 'More' })
    fireEvent.click(circle)
    expect(document.activeElement).toBe(circle)
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('More closes on a press outside it', () => {
    render(<RecordMore items={[{ label: 'Edit', onSelect: () => {} }]} />)
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('More with nothing in it draws nothing', () => {
    const { container } = render(<RecordMore items={[]} />)
    expect(container.innerHTML).toBe('')
  })

  it('the plain list draws its chevron in ink; a record group draws it quiet', () => {
    render(
      <>
        <RecordGroup aria-label="Record"><RecordRow title="One" href="/one" /></RecordGroup>
        <RecordGroup aria-label="Plain" variant="list"><RecordRow title="Two" href="/two" /></RecordGroup>
      </>,
    )
    const chevron = (name: RegExp) => screen.getByRole('link', { name }).querySelector('svg')!
    expect(chevron(/One/)).toHaveClass('text-text-tertiary')
    expect(chevron(/Two/)).toHaveClass('text-text-primary')
    expect(screen.getByRole('region', { name: 'Plain' }).querySelector('.ef-group')).not.toBeNull()
  })

  it('two columns hold the start then the end, in reading order', () => {
    render(<RecordColumns start={<p>first</p>} end={<p>second</p>} />)
    const [a, b] = screen.getAllByText(/first|second/)
    expect(a!.textContent).toBe('first')
    expect(b!.textContent).toBe('second')
  })

  it('loading keeps the name and says what is opening', () => {
    render(<RecordLoading name="Ethan Carter" label="Opening Ethan's record…" />)
    expect(screen.getByRole('status').textContent).toBe("Opening Ethan's record…")
    expect(screen.getByText('Ethan Carter')).toBeTruthy()
  })
})
