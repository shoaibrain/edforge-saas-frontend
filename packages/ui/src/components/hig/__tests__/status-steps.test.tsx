/**
 * StatusSteps (#717 F0b): an ordered list with the current step marked, done
 * steps checked, numbers in the reader's digits and no sideways scroll.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { i18n, initI18n } from '@edforge/i18n'
import { StatusSteps } from '..'

const STEPS = [
  { id: 'draft', label: 'Draft' },
  { id: 'scheduled', label: 'Scheduled' },
  { id: 'marks', label: 'Marks entered' },
  { id: 'published', label: 'Published to families' },
]

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

afterEach(async () => {
  cleanup()
  if (i18n.language !== 'en') await i18n.changeLanguage('en')
})

describe('StatusSteps', () => {
  it('renders an ordered list named by aria-label with the current step marked', () => {
    render(<StatusSteps steps={STEPS} current="marks" aria-label="Exam progress" />)
    const list = screen.getByRole('list', { name: 'Exam progress' })
    expect(list.tagName).toBe('OL')
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(4)
    expect(items[2]).toHaveAttribute('aria-current', 'step')
    expect(items.filter((li) => li.hasAttribute('aria-current'))).toHaveLength(1)
  })

  it('treats earlier steps as done by default, with a check and a spoken "done"', () => {
    render(<StatusSteps steps={STEPS} current="marks" aria-label="Exam progress" />)
    const items = screen.getAllByRole('listitem')
    expect(items.map((li) => li.dataset.state)).toEqual(['done', 'done', 'current', 'later'])
    expect(items[0].querySelector('svg')).not.toBeNull()
    expect(items[0]).toHaveTextContent('Draft, done')
    expect(items[2]).toHaveTextContent('3')
    expect(items[3]).toHaveTextContent('4')
  })

  it('uses the done list when given, and paints the current step on the area mark', () => {
    render(<StatusSteps steps={STEPS} current="scheduled" done={['draft', 'marks']} tone="finance" aria-label="Steps" />)
    const items = screen.getAllByRole('listitem')
    expect(items.map((li) => li.dataset.state)).toEqual(['done', 'current', 'done', 'later'])
    const badge = items[1].querySelector('[data-badge]') as HTMLElement
    expect(badge.style.backgroundColor).toBe('rgb(var(--area-finance-mark))')
  })

  it('defaults to the academics mark', () => {
    render(<StatusSteps steps={STEPS} current="draft" aria-label="Steps" />)
    const badge = screen.getAllByRole('listitem')[0].querySelector('[data-badge]') as HTMLElement
    expect(badge.style.backgroundColor).toBe('rgb(var(--area-academics-mark))')
  })

  it('shares the width, lets labels wrap to two lines and never splits a word', () => {
    render(<StatusSteps steps={STEPS} current="draft" aria-label="Steps" />)
    const list = screen.getByRole('list')
    expect(list.style.gridTemplateColumns).toBe('repeat(4, minmax(min-content, 1fr))')
    // Very large text on a narrow phone scrolls the steps, not the page.
    expect(list.className).toMatch(/overflow-x-auto/)
    expect(screen.getByText('Published to families').className).toContain('line-clamp-2')
  })

  it('passes Nepali labels through and numbers steps in Devanagari', async () => {
    await i18n.changeLanguage('ne')
    const ne = [
      { id: 'a', label: 'मस्यौदा' },
      { id: 'b', label: 'तालिका' },
      { id: 'c', label: 'प्रकाशित' },
    ]
    render(<StatusSteps steps={ne} current="b" aria-label="परीक्षा प्रगति" />)
    const items = within(screen.getByRole('list', { name: 'परीक्षा प्रगति' })).getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('मस्यौदा, पूरा भयो')
    expect(items[1]).toHaveTextContent('२')
    expect(items[2]).toHaveTextContent('३')
    expect(items[2]).toHaveTextContent('प्रकाशित')
  })
})
