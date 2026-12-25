/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * S6-01: the round-4 page head (PageHero `variant="page"`), the summary line
 * (FactsLine `variant="summary"`), the band (PulseBand `strip`, hairlines),
 * BandAction's page tones and the section heading.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { i18n, initI18n } from '@edforge/i18n'
import { Plus } from 'lucide-react'
import { PageHero, SectionHead } from '../PageHero'
import { FactsLine } from '../FactsLine'
import { BandAction } from '../BandAction'
import { PulseBand, PulseSection } from '../Pulse'
import { a11yViolations, expectAccessible } from './a11y-check'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

afterEach(async () => {
  cleanup()
  if (i18n.language !== 'en') await i18n.changeLanguage('en')
})

function StudentsHead({ onAdd = vi.fn(), disabled = false }: { onAdd?: () => void; disabled?: boolean }) {
  return (
    <PageHero
      variant="page"
      title="Students"
      description="272 active · Sunday 21 Mangsir"
      summary={<FactsLine variant="summary" label="Students summary" items={[{ label: '272 active students' }, { label: '5 absent so far' }]} />}
      secondary={<BandAction tone="tint">Import</BandAction>}
      secondaryMenu={<BandAction tone="neutral">More</BandAction>}
      primary={{ label: 'Add student', icon: <Plus className="h-4 w-4" />, onClick: onAdd, disabled, reason: disabled ? 'Ask an admin to add students' : undefined }}
    />
  )
}

describe('PageHero variant="page"', () => {
  it('renders the page title as the one visible h1: the large title on a phone and title-1 from 768 px (T-2)', () => {
    render(<StudentsHead />)
    const h1 = screen.getByRole('heading', { level: 1, name: 'Students' })
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(h1.className).not.toMatch(/sr-only/)
    expect(h1).toHaveClass('large-title', 'md:title-1')
  })

  it('puts the description on the title line from 768 px and the summary line under it on a phone', async () => {
    const { container } = render(<StudentsHead />)
    const description = screen.getByText('272 active · Sunday 21 Mangsir')
    expect(description).toHaveClass('hidden', 'md:inline')
    const summary = screen.getByRole('list', { name: 'Students summary' })
    expect(summary.closest('.md\\:hidden')).not.toBeNull()
    await expectAccessible(container)
  })

  it('with its line below, stacks the words and sets the actions level with their foot (kit .ph)', () => {
    const { container } = render(<PageHero variant="page" title="Classes" description="Winter term" descriptionBelow menu={<button type="button">Add a section</button>} />)
    const words = screen.getByRole('heading', { level: 1 }).parentElement as HTMLElement
    expect(words).toContainElement(screen.getByText('Winter term'))
    expect(words.parentElement).toHaveClass('md:items-end')
    expect(words.parentElement).toContainElement(screen.getByRole('button', { name: 'Add a section' }))
    expect(screen.getByText('Winter term')).toHaveClass('mt-1')
    expect(container.querySelector('header')).toHaveClass('md:pt-2', 'md:pb-1')
  })

  it('lets a page that has no gap under its head ask for the whole space below', () => {
    const { container } = render(<PageHero variant="page" title="Students" description="438 enrolled" descriptionBelow className="md:pb-5" />)
    const head = container.querySelector('header')
    expect(head).toHaveClass('md:pt-2', 'md:pb-5')
    expect(head).not.toHaveClass('md:pb-1')
  })

  it('shows the primary as a 44 px circle on a phone and a pill from 768 px, both named and both acting', () => {
    const onAdd = vi.fn()
    render(<StudentsHead onAdd={onAdd} />)
    const [round, pill] = screen.getAllByRole('button', { name: 'Add student' })
    expect(round).toHaveClass('h-11', 'w-11', 'rounded-full', 'md:hidden')
    expect(within(round).getByText('Add student')).toHaveClass('sr-only')
    expect(pill).toHaveClass('hidden', 'md:inline-flex')
    fireEvent.click(round)
    fireEvent.click(pill)
    expect(onAdd).toHaveBeenCalledTimes(2)
  })

  it('keeps secondary actions for 1024 px and up and the More menu for 768–1023 px', () => {
    render(<StudentsHead />)
    expect(screen.getByRole('button', { name: 'Import' }).parentElement).toHaveClass('hidden', 'lg:flex')
    expect(screen.getByRole('button', { name: 'More' }).parentElement).toHaveClass('hidden', 'md:flex', 'lg:hidden')
  })

  it('writes why a blocked primary is blocked and points both buttons at it', async () => {
    const { container } = render(<StudentsHead disabled />)
    const reason = screen.getByText('Ask an admin to add students')
    for (const b of screen.getAllByRole('button', { name: 'Add student' })) {
      expect(b).toBeDisabled()
      expect(b).toHaveAttribute('aria-describedby', reason.id)
    }
    await expectAccessible(container)
  })

  it('draws a pushed title at 26/32 under its 13/600 line, both inside the h1', () => {
    render(<PageHero variant="page" eyebrow="Receipt R-2083-4411" title="NPR 24,000" back={{ label: 'Payments', href: '/payments' }} />)
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(h1).toHaveAccessibleName('Receipt R-2083-4411NPR 24,000')
    expect(within(h1).getByText('Receipt R-2083-4411')).toHaveClass('text-phone-footnote', 'font-semibold')
    expect(within(h1).getByText('NPR 24,000')).toHaveClass('max-md:text-phone-title2', 'max-md:leading-8')
    expect(screen.getByRole('link', { name: 'Payments' })).toHaveAttribute('href', '/payments')
  })

  it('keeps the back link to the phone; from 768 px the breadcrumb is the way back (S7-07)', () => {
    const { unmount } = render(<PageHero variant="page" title="NPR 24,000" back={{ label: 'Payments', href: '/payments' }} />)
    expect(screen.getByRole('link', { name: 'Payments' })).toHaveClass('hidden', 'phone:inline-flex')
    unmount()
    render(<PageHero title="Mid-term exam" back={{ label: 'Exams', href: '/academics/exams' }} />)
    expect(screen.getByRole('link', { name: 'Exams' })).toHaveClass('hidden', 'phone:inline-flex')
  })

  it('leaves the detail header as it was', () => {
    render(<PageHero title="Mid-term exam" primary={{ label: 'Start', onClick: vi.fn() }} />)
    const h1 = screen.getByRole('heading', { level: 1, name: 'Mid-term exam' })
    expect(h1).toHaveClass('text-3xl', 'sm:text-4xl')
    expect(screen.getAllByRole('button', { name: 'Start' })).toHaveLength(1)
  })
})

describe('FactsLine variant="summary"', () => {
  it('leads with the first fact in the primary ink and separates the rest with a hidden "·"', async () => {
    const { container } = render(
      <FactsLine variant="summary" label="Students summary" items={[{ label: '272 active students' }, { value: '5', label: 'absent so far' }, { label: '113 of 272 marked' }]} />,
    )
    const items = within(screen.getByRole('list', { name: 'Students summary' })).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[0]).toHaveClass('font-semibold')
    expect(items[1]).toHaveTextContent('· 5 absent so far')
    expect(items[1].querySelector('[aria-hidden="true"]')).toHaveTextContent('·')
    await expectAccessible(container)
  })

  it('opens the band one tap away: a "Summary" button that says whether it is open', async () => {
    const onToggle = vi.fn()
    const { rerender, container } = render(
      <>
        <FactsLine variant="summary" label="Students summary" items={[{ label: '272 active students' }]} disclosure={{ expanded: false, onToggle, controls: 'band' }} />
        <div id="band" />
      </>,
    )
    const button = screen.getByRole('button', { name: 'Summary' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).toHaveAttribute('aria-controls', 'band')
    expect(button).toHaveClass('min-h-11')
    fireEvent.click(button)
    expect(onToggle).toHaveBeenCalledOnce()
    rerender(
      <>
        <FactsLine variant="summary" label="Students summary" items={[{ label: '272 active students' }]} disclosure={{ expanded: true, onToggle, controls: 'band' }} />
        <div id="band" />
      </>,
    )
    expect(screen.getByRole('button', { name: 'Summary' })).toHaveAttribute('aria-expanded', 'true')
    await expectAccessible(container)
  })

  it('says "Summary" in Nepali under ne', async () => {
    await i18n.changeLanguage('ne')
    render(<FactsLine variant="summary" label="सारांश" items={[{ label: '२७२ सक्रिय विद्यार्थी' }]} disclosure={{ expanded: false, onToggle: vi.fn() }} />)
    expect(screen.getByRole('button', { name: 'सारांश' })).toBeInTheDocument()
  })

  it('keeps the facts line as it was', () => {
    render(<FactsLine label="Course facts" items={[{ value: '5', label: 'credit hours' }]} />)
    expect(screen.getByText('5').tagName).toBe('B')
  })
})

describe('the band (PulseBand, round 4)', () => {
  function Band() {
    return (
      <PulseBand label="Students summary" head={<span>Year 2083/84 · 10 grades</span>} strip={<div data-testid="strip">strip</div>}>
        <PulseSection tone="violet" label="Enrolled" value="272" unit="active students" caption="Grades 1–5 142" />
        <PulseSection tone="teal" label="Today" value="113" unit="of 272 marked" action={<a href="/attendance">Attendance →</a>} />
      </PulseBand>
    )
  }

  it('draws the head row, the padded strip and the columns, divided by 0.5 px hairlines at 15 %', async () => {
    const { container } = render(<Band />)
    const band = screen.getByRole('region', { name: 'Students summary' })
    const [head, strip, columns] = Array.from(band.children)
    expect(head).toHaveTextContent('Year 2083/84')
    expect(head).toHaveClass('border-b-[0.5px]', 'border-[rgb(var(--border-primary)/0.15)]', 'text-phone-footnote')
    expect(strip).toContainElement(screen.getByTestId('strip'))
    expect(strip).toHaveClass('grid', 'gap-3', 'px-3.5', 'md:px-5', 'border-b-[0.5px]')
    expect(columns.className).toContain('grid-cols-2')
    expect(columns.className).toContain('md:grid-flow-col')
    expect(columns.children).toHaveLength(2)
    await expectAccessible(container)
  })

  it('sets a column figure in the figure style (Anek 28/32), in tabular figures', () => {
    render(<Band />)
    expect(screen.getByText('272')).toHaveClass('figure', 'tabular-nums')
    expect(screen.getByText('active students')).toHaveClass('text-phone-footnote')
  })
})

describe('BandAction page tones', () => {
  it('adds tint and neutral pills', () => {
    render(
      <>
        <BandAction tone="tint" icon={<Plus />}>Import</BandAction>
        <BandAction tone="neutral">More</BandAction>
      </>,
    )
    expect(screen.getByRole('button', { name: 'Import' })).toHaveClass('bg-[rgb(var(--tint-soft))]', 'text-[rgb(var(--tint-ink))]', 'h-10', 'rounded-xl')
    expect(screen.getByRole('button', { name: 'More' })).toHaveClass('bg-[rgb(var(--background-tertiary))]')
  })

  it('draws a round link with the icon alone and the words as its name', async () => {
    const { container } = render(
      <BandAction tone="primary" shape="round" icon={<Plus />} href="/students/new">
        Add student
      </BandAction>,
    )
    const link = screen.getByRole('link', { name: 'Add student' })
    expect(link).toHaveAttribute('href', '/students/new')
    expect(link).toHaveClass('h-11', 'w-11', 'rounded-full')
    await expectAccessible(container)
  })
})

describe('SectionHead', () => {
  it('is a 20/700 heading with a quiet note and one link at the end', async () => {
    const onMore = vi.fn()
    const { container } = render(<SectionHead title="Coming up" note="from the calendar" more={{ label: 'Calendar', onClick: onMore }} level={3} />)
    const h = screen.getByRole('heading', { level: 3, name: 'Coming up' })
    expect(h).toHaveClass('text-xl', 'font-bold', 'tracking-[-0.01em]')
    expect(screen.getByText('from the calendar')).toHaveClass('text-phone-footnote')
    fireEvent.click(screen.getByRole('link', { name: 'Calendar' }))
    expect(onMore).toHaveBeenCalledOnce()
    await expectAccessible(container)
  })
})

describe('a11y rule check', () => {
  it('reports the rules a kit part can break', () => {
    const { container } = render(
      <div>
        <button type="button" />
        <a href="/x">
          <button type="button">inner</button>
        </a>
        <ul>
          <div>not an item</div>
        </ul>
        <span aria-pressed="true">x</span>
        <div aria-hidden="true">
          <button type="button">hidden</button>
        </div>
        <span aria-describedby="nowhere">y</span>
        <h2 />
      </div>,
    )
    const found = a11yViolations(container).join('\n')
    for (const rule of ['no accessible name', 'control inside a control', 'list child is not <li>', 'aria-pressed off a button', 'focusable inside aria-hidden', 'missing id', 'empty heading']) {
      expect(found).toContain(rule)
    }
  })
})
