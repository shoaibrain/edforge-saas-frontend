import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DaySpine, DaySpineSkeleton, OverviewLeadSkeleton, OverviewColumns, OverviewLead, OverviewNeeds, OverviewPill, OverviewSection, OverviewTask, type SpineRowView } from '..'

const rows: SpineRowView[] = [
  { key: 'p1', time: '9:30 AM', name: 'Period 1', st: 'past', items: [{ key: 'nm', title: 'Grade 9 B and Grade 7 A didn’t take attendance', tone: 'warning', sub: 'Period 1 ended at 10:15 AM.' }] },
  { key: 'p2', time: '10:15 AM', name: 'Period 2', st: 'now', p: 73, now: { time: '10:48 AM', bell: 'Bell in 12 min' }, items: [{ key: 'nt', title: 'Grade 6 A has no teacher for Art', action: <a href="#cover">Find a cover</a> }] },
  { key: 'lunch', time: '11:45 AM', name: 'Lunch', st: 'brk', quiet: '30 minutes. Paul Rivera is on lunch duty.', items: [] },
  { key: 'home', time: '4:00 PM', name: 'Dismissal', st: 'end', items: [] },
]

describe('DaySpine', () => {
  it('draws one row per bell row with the now row marked for every reader', () => {
    render(<DaySpine label="The school day, period by period" rows={rows} nowWord=", now" />)
    const list = screen.getByRole('region', { name: 'The school day, period by period' })
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(4)
    expect(items[1]).toHaveTextContent('Period 2, now10:48 AMBell in 12 min')
    expect(items[1].style.getPropertyValue('--p')).toBe('73%')
    expect(within(items[1]).getByRole('link', { name: 'Find a cover' })).toBeInTheDocument()
    expect(items[2]).toHaveTextContent('30 minutes. Paul Rivera is on lunch duty.')
  })

  it('says now only on the row that is now', () => {
    render(<DaySpine label="Day" rows={rows} nowWord=", now" />)
    expect(screen.getAllByText(', now')).toHaveLength(1)
  })

  // At 1024 px a button beside the words left them a word a line; the browser spec today-leave-card measures it.
  it('puts a card’s button under its words when they don’t fit side by side, and measures its own column', () => {
    render(<DaySpine label="Day" rows={rows} nowWord=", now" />)
    expect(screen.getByRole('region', { name: 'Day' })).toHaveClass('@container/day')
    const button = screen.getByRole('link', { name: 'Find a cover' })
    const card = button.parentElement!.parentElement!
    expect(card).toHaveClass('flex-wrap', 'narrow-day:flex-col')
    expect(card.firstElementChild).toHaveTextContent('Grade 6 A has no teacher for Art')
    expect(card.firstElementChild).toHaveClass('basis-60', 'narrow-day:basis-auto')
  })
})

describe('OverviewLead', () => {
  it('states the finding as a heading and the figures as one line of text', () => {
    render(<OverviewLead eyebrow="This morning, so far" sentence="412 of 438 students are in" figures={[{ value: '44 of 48', label: 'staff in' }, { value: '26', label: 'classes in session' }]} />)
    expect(screen.getByRole('heading', { level: 2, name: '412 of 438 students are in' })).toBeInTheDocument()
    expect(screen.getByText(/staff in/).closest('p')).toHaveTextContent('44 of 48 staff in · 26 classes in session')
  })

  it('keeps the words in the heading when the sentence opens something, with the link over it', () => {
    render(<OverviewLead sentence="412 of 438 students are in" sentenceHref="/students" />)
    const link = screen.getByRole('link', { name: '412 of 438 students are in' })
    expect(link).toHaveAttribute('href', '/students')
    // The drawn heading has its own look; a link around the words would change it.
    expect(screen.getByRole('heading', { name: '412 of 438 students are in' })).not.toContainElement(link)
  })
})

describe('OverviewColumns', () => {
  it('names the side column and leaves it out when there is none', () => {
    const { rerender } = render(<OverviewColumns main={<p>day</p>} side={<p>late</p>} sideLabel="Not on the clock" />)
    expect(screen.getByRole('complementary', { name: 'Not on the clock' })).toHaveTextContent('late')
    rerender(<OverviewColumns main={<p>day</p>} />)
    expect(screen.queryByRole('complementary')).toBeNull()
  })
})

describe('OverviewSection', () => {
  it('draws rows under its heading, and only its error when it failed', () => {
    const r = [{ key: 'a', title: 'Blake Bennett, 10 A', sub: 'Card · 10:41 AM', value: '$5,100', strong: true }]
    const { rerender } = render(<OverviewSection title="The counter this morning" summary="14 payments, $38,400, as of 10:48 AM." rows={r} />)
    expect(screen.getByRole('region', { name: 'The counter this morning' })).toHaveTextContent('Blake Bennett, 10 ACard · 10:41 AM$5,100')
    rerender(<OverviewSection title="The counter this morning" rows={r} error={<p>Payments couldn’t load.</p>} />)
    expect(screen.queryByText('Blake Bennett, 10 A')).toBeNull()
    expect(screen.getByText('Payments couldn’t load.')).toBeInTheDocument()
  })
})

describe('OverviewNeeds', () => {
  it('draws nothing when no row needs anyone', () => {
    const { container } = render(<OverviewNeeds title="Not on the clock" rows={[]} />)
    expect(container.firstChild).toBeNull()
  })

  it('names the block and keeps each row with its one action', () => {
    const onSelect = vi.fn()
    render(
      <OverviewNeeds
        beside
        title="Not on the clock"
        rows={[{
          key: 'late',
          tile: <svg />,
          title: '24 invoices are late',
          sub: '$143,280 · up to 72 days late',
          subTone: 'warning',
          action: <OverviewPill onSelect={onSelect}>See 24 late invoices</OverviewPill>,
        }]}
      />,
    )
    expect(screen.getByRole('region', { name: 'Not on the clock' })).toBeInTheDocument()
    expect(screen.getByText('$143,280 · up to 72 days late')).toHaveClass('text-state-warning-fg')
    fireEvent.click(screen.getByRole('button', { name: 'See 24 late invoices' }))
    expect(onSelect).toHaveBeenCalledOnce()
  })

  it('makes the whole row the link on a phone, with no button', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('max-width'), media: query, addEventListener: () => {}, removeEventListener: () => {} }))
    render(
      <OverviewNeeds
        title="Not on the clock"
        rows={[{ key: 'late', tile: <svg />, title: '24 invoices are late', action: <OverviewPill href="/late">See 24 late invoices</OverviewPill>, open: { href: '/late', label: 'See 24 late invoices' } }]}
      />,
    )
    // The name starts with what the row shows (label in name), then says where it goes.
    const row = screen.getByRole('link', { name: /^24 invoices are late.*See 24 late invoices$/ })
    expect(row).not.toHaveAttribute('aria-label')
    expect(screen.getByText('See 24 late invoices')).toHaveClass('sr-only')
    expect(screen.queryByRole('button')).toBeNull()
    vi.unstubAllGlobals()
  })

  it('shows the block error in place of the card, never the page', () => {
    render(<OverviewNeeds title="Not on the clock" rows={[]} error={<p>Couldn't load this.</p>} />)
    expect(screen.getByText("Couldn't load this.")).toBeInTheDocument()
  })
})

describe('OverviewSection rows', () => {
  it('draws a date tile and a chevron on a row that opens something', () => {
    render(
      <OverviewSection
        title="This week"
        rows={[{ key: 'ptm', date: { day: 'Thursday', date: 'Feb 11' }, title: 'Parent-teacher meetings, Grades 8 to 12', href: '#ptm' }, { key: 'x', title: 'Not a link' }]}
      />,
    )
    const link = screen.getByRole('link', { name: /Parent-teacher meetings/ })
    expect(within(link).getByText('Thursday')).toBeInTheDocument()
    expect(link.querySelectorAll('svg')).toHaveLength(1)
    expect(screen.getByText('Not a link').closest('div')!.querySelector('svg')).toBeNull()
  })
})


describe('Overview skeletons', () => {
  it('keeps the day in its shape: six hours, two with a card', () => {
    const { container } = render(<DaySpineSkeleton />)
    expect(container.querySelectorAll('li')).toHaveLength(6)
    expect(container.querySelectorAll('[data-skeleton]').length).toBeGreaterThanOrEqual(6 * 2 + 4)
  })

  it('draws the lead as three bars', () => {
    const { container } = render(<OverviewLeadSkeleton />)
    expect(container.querySelectorAll('[data-skeleton]')).toHaveLength(3)
  })
})

describe('OverviewTask', () => {
  it('names the card by its heading and keeps one button', () => {
    render(<OverviewTask eyebrow="Next exam" title="Winter term exams start in 2 days" line="4 papers have no setter." extra={<ol aria-label="Stage" />} action={<a className="ef-btn filled" href="#assign">Assign 4 papers</a>} />)
    const card = screen.getByRole('region', { name: 'Winter term exams start in 2 days' })
    expect(within(card).getByText('Next exam')).toBeInTheDocument()
    expect(within(card).getByRole('list', { name: 'Stage' })).toBeInTheDocument()
    expect(within(card).getAllByRole('link')).toHaveLength(1)
  })
})

describe('OverviewSection heading link', () => {
  it('takes only its words when it has no address, so the heading keeps its line', () => {
    render(<OverviewSection title="On duty tonight" link={{ label: 'Duty for the week', onSelect: vi.fn(), plain: true }} />)
    const link = screen.getByRole('button', { name: 'Duty for the week' })
    expect(link.className).not.toContain('w-full')
    expect(link.querySelector('svg')).toBeNull()
  })
})
