import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FilterTabs } from '../FilterTabs'

const tabs = [
  { key: 'all', label: 'All', count: 12 },
  { key: 'active', label: 'Active', count: 4 },
  { key: 'archived', label: 'Archived' },
]

describe('FilterTabs', () => {
  it('renders semantic tabs with the active tab selected', () => {
    render(<FilterTabs tabs={tabs} activeTab="active" onTabChange={() => undefined} />)

    expect(screen.getByRole('tab', { name: /All/ }).getAttribute('aria-selected')).toBe('false')
    expect(screen.getByRole('tab', { name: /Active/ }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByText('4')).toBeTruthy()
  })

  it('calls onTabChange when a tab is clicked', async () => {
    const onTabChange = vi.fn()
    render(<FilterTabs tabs={tabs} activeTab="all" onTabChange={onTabChange} />)

    await userEvent.click(screen.getByRole('tab', { name: /Archived/ }))

    expect(onTabChange).toHaveBeenCalledWith('archived')
  })

  it('supports arrow-key roving focus', async () => {
    render(<FilterTabs tabs={tabs} activeTab="all" onTabChange={() => undefined} />)

    const all = screen.getByRole('tab', { name: /All/ })
    const active = screen.getByRole('tab', { name: /Active/ })
    const archived = screen.getByRole('tab', { name: /Archived/ })

    all.focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(document.activeElement).toBe(active)

    await userEvent.keyboard('{End}')
    expect(document.activeElement).toBe(archived)

    await userEvent.keyboard('{ArrowRight}')
    expect(document.activeElement).toBe(all)
  })

  // HQ QA P1-8 (#978): 44 px on touch. jsdom applies no media queries, so this checks the classes.
  it('keeps each pill its drawn height and takes taps over 44px on touch', () => {
    render(<FilterTabs tabs={tabs} activeTab="all" onTabChange={() => undefined} />)

    for (const tab of screen.getAllByRole('tab')) {
      const classes = tab.className.split(/\s+/)
      expect(classes).toEqual(expect.arrayContaining(['py-1.5', 'touch:min-w-11']))
      expect(classes.filter((c) => /^touch:(min-)?h-/.test(c))).toEqual([])
      expect(classes).toEqual(
        expect.arrayContaining(['relative', 'touch:after:absolute', 'touch:after:min-h-11', 'touch:after:min-w-11']),
      )
    }
    // wrapped rows stand far enough apart that two tap areas never cover each other
    expect(screen.getByRole('tablist')).toHaveClass('touch:gap-y-4')
  })
})
