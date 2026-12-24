import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
  Button,
  EmptyState,
  ErrorState,
  InlineAlert,
  LoadingState,
  PageShell,
  SegmentedControl,
  Tabs,
} from '../../index'

describe('state primitives', () => {
  it('renders semantic inline alerts', () => {
    render(
      <InlineAlert variant="warning" title="Heads up">
        Calendar defaults may need review.
      </InlineAlert>
    )

    expect(screen.getByRole('status').textContent).toContain('Heads up')
    expect(screen.getByText('Calendar defaults may need review.')).toBeTruthy()
  })

  it('draws the kit neutral banner: no line, tertiary ground, primary text, the caller\'s icon only', () => {
    render(
      <InlineAlert variant="neutral" icon={<svg data-testid="wifi" />}>
        You're offline. Showing what was saved at 10:12 AM.
      </InlineAlert>
    )
    const box = screen.getByRole('status')
    for (const c of ['border-0', 'bg-[rgb(var(--background-tertiary))]', 'text-[rgb(var(--text-primary))]', 'rounded-[var(--radius-md)]', 'px-3.5', 'py-3', 'leading-5']) expect(box.classList).toContain(c)
    expect(box.className).not.toMatch(/state-info/)
    expect(screen.getByTestId('wifi').parentElement?.className).toContain('[&_svg]:size-[18px]')
  })

  it('a neutral banner with no icon has no empty icon slot', () => {
    render(<InlineAlert variant="neutral">Saved on this device.</InlineAlert>)
    expect(screen.getByRole('status').children).toHaveLength(1)
  })

  it('draws the kit gray, plain ink, danger text and danger fill buttons', () => {
    const want: Record<string, string[]> = {
      gray: ['bg-[rgb(var(--background-tertiary))]', 'text-[rgb(var(--text-primary))]', 'hover:brightness-[.97]'],
      'plain-ink': ['bg-transparent', 'text-[rgb(var(--tint-ink))]', 'hover:bg-[rgb(var(--tint-soft))]'],
      'danger-text': ['bg-transparent', 'text-[rgb(var(--state-danger-fg))]', 'hover:bg-[rgb(var(--state-danger-bg))]'],
      'danger-fill': ['bg-[rgb(var(--action-danger-bg))]', 'text-[rgb(var(--action-danger-fg))]'],
    }
    for (const [variant, classes] of Object.entries(want)) {
      const { unmount } = render(<Button variant={variant as 'gray'}>Go</Button>)
      const b = screen.getByRole('button', { name: 'Go' })
      for (const c of [...classes, 'font-semibold', 'rounded-xl', 'leading-5.5', 'touch:h-11', 'active:[transform:scale(.96)]', 'disabled:opacity-45']) expect(b.classList).toContain(c)
      unmount()
    }
  })

  it('draws the kit filled button', () => {
    render(<Button variant="filled">Admit a student</Button>)
    const b = screen.getByRole('button', { name: 'Admit a student' })
    for (const c of ['bg-[rgb(var(--tint))]', 'text-[rgb(var(--on-tint))]', 'hover:bg-[rgb(var(--tint-pressed))]', 'font-semibold', 'rounded-xl', 'leading-5.5', 'touch:h-11']) expect(b.classList).toContain(c)
  })

  it('draws the kit tinted plain button', () => {
    render(<Button variant="plain">Import students</Button>)
    const b = screen.getByRole('button', { name: 'Import students' })
    for (const c of ['bg-transparent', 'font-semibold', 'text-[rgb(var(--tint))]', 'hover:bg-[rgb(var(--tint-soft))]', 'hover:text-[rgb(var(--tint-ink))]', 'rounded-xl', 'touch:h-11']) expect(b.classList).toContain(c)
    expect(b.className).not.toMatch(/touch:text-base/)
    expect(b.className).not.toMatch(/(^|\s)(font-medium|rounded-lg|transition-all)(\s|$)/)
    for (const c of ['active:[transform:scale(.96)]', 'motion-reduce:active:[transform:none]', 'disabled:opacity-45', 'disabled:cursor-not-allowed', 'disabled:pointer-events-auto']) expect(b.classList).toContain(c)
    expect(b.className).not.toMatch(/(^|\s)(disabled:opacity-50|disabled:pointer-events-none)(\s|$)/)
  })

  it('renders empty, loading, and error states with actions', () => {
    render(
      <>
        <EmptyState title="No schools yet" action={<Button>Add school</Button>} />
        <LoadingState label="Loading settings" />
        <ErrorState title="Could not load settings" action={<Button variant="outline">Retry</Button>} />
      </>
    )

    expect(screen.getByText('No schools yet')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Add school' })).toBeTruthy()
    expect(screen.getByRole('status').textContent).toContain('Loading settings')
    expect(screen.getByRole('alert').textContent).toContain('Could not load settings')
  })
})

describe('Tabs', () => {
  it('renders accessible tabs and handles selection', () => {
    let selected = 'hierarchy'
    const { rerender } = render(
      <Tabs
        value={selected}
        onChange={(next) => {
          selected = next
        }}
        tabs={[
          { id: 'hierarchy', label: 'Hierarchy', count: 3 },
          { id: 'details', label: 'Details' },
        ]}
      />
    )

    expect(screen.getByRole('tab', { name: /Hierarchy/ }).getAttribute('aria-selected')).toBe('true')
    fireEvent.click(screen.getByRole('tab', { name: 'Details' }))
    rerender(
      <Tabs
        value={selected}
        onChange={(next) => {
          selected = next
        }}
        tabs={[
          { id: 'hierarchy', label: 'Hierarchy', count: 3 },
          { id: 'details', label: 'Details' },
        ]}
      />
    )
    expect(screen.getByRole('tab', { name: 'Details' }).getAttribute('aria-selected')).toBe('true')
  })

  it('moves selection with arrow keys and roving tabindex', () => {
    const onChange = vi.fn()
    render(
      <Tabs
        value="hierarchy"
        onChange={onChange}
        tabs={[
          { id: 'hierarchy', label: 'Hierarchy' },
          { id: 'details', label: 'Details' },
        ]}
      />
    )

    const tablist = screen.getByRole('tablist')
    const selectedTab = screen.getByRole('tab', { name: 'Hierarchy' })
    const otherTab = screen.getByRole('tab', { name: 'Details' })
    expect(selectedTab.getAttribute('tabindex')).toBe('0')
    expect(otherTab.getAttribute('tabindex')).toBe('-1')

    fireEvent.keyDown(tablist, { key: 'ArrowRight' })
    expect(onChange).toHaveBeenCalledWith('details')
  })
})

describe('SegmentedControl', () => {
  it('exposes group semantics with aria-pressed buttons', () => {
    render(
      <SegmentedControl
        aria-label="Density"
        value="comfortable"
        onChange={() => {}}
        tabs={[
          { id: 'comfortable', label: 'Comfortable' },
          { id: 'compact', label: 'Compact' },
        ]}
      />
    )

    expect(screen.getByRole('radiogroup', { name: 'Density' })).toBeTruthy()
    const selected = screen.getByRole('radio', { name: 'Comfortable' })
    expect(selected.getAttribute('aria-checked')).toBe('true')
    expect(selected.tabIndex).toBe(0)
    expect(screen.getByRole('radio', { name: 'Compact' }).tabIndex).toBe(-1)
    expect(selected.getAttribute('role')).not.toBe('tab')
  })

  it('is the kit segmented control (.ef-seg): a radiogroup whose arrows move the choice', () => {
    const onChange = vi.fn()
    render(
      <SegmentedControl
        aria-label="Appearance"
        value="dark"
        onChange={onChange}
        tabs={[
          { id: 'light', label: 'Light' },
          { id: 'dark', label: 'Dark' },
        ]}
      />
    )
    const group = screen.getByRole('radiogroup', { name: 'Appearance' })
    expect(group).toHaveClass('ef-seg')
    expect(screen.getByRole('radio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('radio', { name: 'Light' })).toHaveAttribute('aria-checked', 'false')
    fireEvent.keyDown(group, { key: 'ArrowLeft' })
    expect(onChange).toHaveBeenCalledWith('light')
  })
})

describe('PageShell', () => {
  it('renders semantic main layout with recipe width classes', () => {
    render(<PageShell variant="wizard">Wizard body</PageShell>)

    const main = screen.getByRole('main')
    expect(main.className).toContain('max-w-3xl')
    expect(main.textContent).toBe('Wizard body')
  })
})
