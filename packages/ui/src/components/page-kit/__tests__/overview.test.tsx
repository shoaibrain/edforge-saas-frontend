/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * S6-10: the overview kit as the P-3 round-4 boards draw it: the head
 * (PageHero `variant="overview"`), the band as the hero (strip + figure
 * columns, each with its one action), panels with the band's head row, and
 * the quiet link rows.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { i18n, initI18n } from '@edforge/i18n'
import { BookOpen, CalendarDays, Clock, LayoutGrid, School } from 'lucide-react'
import { PageHero } from '../PageHero'
import { BandAction } from '../BandAction'
import { PulseBand, PulseSection, StackBar } from '../Pulse'
import { OverviewLinks, OverviewPanel, type OverviewLink } from '../Overview'
import { expectAccessible } from './a11y-check'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

afterEach(async () => {
  cleanup()
  if (i18n.language !== 'en') await i18n.changeLanguage('en')
})

const SETUP: OverviewLink[] = [
  { id: 'year', label: 'School year', count: '2083 open', icon: CalendarDays, tone: 'teal', href: '/academics/year' },
  { id: 'periods', label: 'Periods and bells', count: '3 bell sets', icon: Clock, tone: 'blue', href: '/academics/periods' },
  { id: 'grades', label: 'Grades and classes', icon: LayoutGrid, tone: 'violet', href: '/academics/grades' },
  { id: 'rooms', label: 'Rooms', count: 16, icon: School, tone: 'gold', href: '/academics/rooms' },
]

function AcademicsOverview({ onSeeThem = vi.fn() }: { onSeeThem?: () => void }) {
  return (
    <main>
      <PageHero variant="overview" title="Academics" secondary={<BandAction tone="neutral" icon={<BookOpen className="h-4 w-4" />} href="/curriculum">Curriculum</BandAction>} />
      <div className="flex flex-col gap-4.5">
        <PulseBand label="Academics today" head={<span>Today · Sunday 21 Mangsir</span>} strip={<div data-testid="rooms">rooms</div>}>
          <PulseSection tone="teal" label="Attendance" value="113" unit="of 272 marked" caption="4 of 10 classrooms taken · 5 absent">
            <StackBar label="113 of 272 marked" parts={[{ value: 113, tone: 'done' }, { value: 159, tone: 'rest' }]} />
          </PulseSection>
          <PulseSection tone="red" label="At risk" value="11" unit="students" caption="below 90% this term" go={{ label: 'See them', href: '/students?flag=below90', onClick: onSeeThem }} />
          <PulseSection tone="violet" label="Exams" value="2" unit="ready to publish" go={{ label: 'Review', href: '/exams' }} />
        </PulseBand>
        <OverviewPanel title="Coming up" note="from the calendar" more={{ label: 'Calendar', href: '/calendar' }}>
          <p>22 Mangsir · Parent–teacher meeting</p>
        </OverviewPanel>
        <OverviewLinks label="Set up" items={SETUP} />
      </div>
    </main>
  )
}

describe('PageHero variant="overview"', () => {
  it('keeps the large title on a phone and leaves it to screen readers from 768 px, the links at every width', () => {
    render(<AcademicsOverview />)
    const h1 = screen.getByRole('heading', { level: 1, name: 'Academics' })
    expect(h1).toHaveClass('large-title', 'md:sr-only')
    expect(h1).not.toHaveClass('sr-only')
    const curriculum = screen.getByRole('link', { name: 'Curriculum' })
    expect(curriculum).toHaveAttribute('href', '/curriculum')
    expect(curriculum.parentElement).toHaveClass('flex')
    expect(curriculum.parentElement).not.toHaveClass('hidden')
  })
})

describe('the band as the hero', () => {
  it('draws the picture strip above figure columns, each column with its one action', async () => {
    const onSeeThem = vi.fn()
    const { container } = render(<AcademicsOverview onSeeThem={onSeeThem} />)
    const band = screen.getByRole('region', { name: 'Academics today' })
    expect(within(band).getByTestId('rooms')).toBeInTheDocument()
    const seeThem = within(band).getByRole('link', { name: 'See them' })
    expect(seeThem).toHaveAttribute('href', '/students?flag=below90')
    expect(seeThem).toHaveClass('ml-auto', 'font-semibold', 'text-[rgb(var(--tint))]', 'touch:min-h-11')
    expect(seeThem.querySelector('[aria-hidden="true"]')).toHaveTextContent('→')
    fireEvent.click(seeThem)
    expect(onSeeThem).toHaveBeenCalledOnce()
    expect(within(band).getByRole('link', { name: 'Review' })).toHaveAttribute('href', '/exams')
    await expectAccessible(container)
  })
})

describe('OverviewPanel', () => {
  it('uses the band’s surface and head row: the bold title, the quiet note, one link, then the body', () => {
    render(<AcademicsOverview />)
    const panel = screen.getByRole('region', { name: 'Coming up' })
    const [head, body] = Array.from(panel.children)
    expect(panel.children).toHaveLength(2)
    expect(within(head as HTMLElement).getByText('Coming up').tagName).toBe('B')
    expect(head).toHaveTextContent('Coming up· from the calendarCalendar→')
    expect(within(head as HTMLElement).getByRole('link', { name: 'Calendar' })).toHaveAttribute('href', '/calendar')
    expect(body).toHaveTextContent('Parent–teacher meeting')
    expect(body).toHaveClass('last:border-b-0')
  })
})

describe('OverviewLinks', () => {
  it('is a named list of quiet pill links, each led by a 22 px crayon chip, with what it holds after the label', async () => {
    const { container } = render(<OverviewLinks label="Set up" items={SETUP} />)
    const list = screen.getByRole('list', { name: 'Set up' })
    const links = within(list).getAllByRole('link')
    expect(links.map((l) => l.textContent)).toEqual(['School year 2083 open', 'Periods and bells 3 bell sets', 'Grades and classes', 'Rooms 16'])
    expect(links[0]).toHaveAttribute('href', '/academics/year')
    expect(links[0]).toHaveClass('h-9', 'rounded-full', 'text-sm', 'font-semibold')
    const chip = links[0].querySelector('[data-tone="teal"]')
    expect(chip).toHaveAttribute('aria-hidden', 'true')
    expect(chip).toHaveClass('h-5.5', 'w-5.5', 'rounded-[7px]')
    await expectAccessible(container)
  })

  it('writes a count in the reader’s digits, and leaves out one that is not known', async () => {
    await i18n.changeLanguage('ne')
    render(<OverviewLinks label="सेटअप" items={[{ ...SETUP[3] }, { ...SETUP[1], count: null }]} />)
    const links = within(screen.getByRole('list', { name: 'सेटअप' })).getAllByRole('link')
    expect(links[0]).toHaveTextContent('Rooms १६')
    expect(links[1]).toHaveTextContent(/^Periods and bells$/)
  })

  it('acts on a click when it has a handler', () => {
    const onOpen = vi.fn()
    render(<OverviewLinks label="Also in Finance" items={[{ id: 'agreements', label: 'Agreements', count: 5, icon: CalendarDays, tone: 'teal', onClick: onOpen }]} />)
    fireEvent.click(screen.getByRole('link', { name: 'Agreements 5' }))
    expect(onOpen).toHaveBeenCalledOnce()
  })
})

describe('PulseBand stack', () => {
  const grid = (stack?: boolean) => {
    const { container, unmount } = render(
      <PulseBand label="Fees" stack={stack}>
        <PulseSection tone="gold" label="A year at school" value="NPR 1,26,000" />
        <PulseSection tone="teal" label="Billed" value="NPR 2,61,00,000" />
      </PulseBand>,
    )
    const cls = (container.querySelector('section > div.grid') as HTMLElement).className
    unmount()
    return cls
  }

  it('puts wide figures one under another below 640 px, and two to a row otherwise', () => {
    expect(grid(true)).toContain('max-sm:grid-cols-1')
    expect(grid(true)).toContain('max-sm:[&>*:nth-child(even)]:border-l-0')
    expect(grid()).not.toContain('max-sm:grid-cols-1')
  })
})

describe('PulseSection label', () => {
  it('is written as given, not in capitals: the approved screens set nothing in capitals', () => {
    render(<PulseSection tone="teal" label="At risk" />)
    expect(screen.getByText('At risk').parentElement!.className).not.toMatch(/uppercase|tracking-/)
  })
})
