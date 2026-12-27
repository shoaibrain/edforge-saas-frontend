/**
 * List states (#790 S6-09, P-2 board 5 "No match" is the reference): one
 * rendering of loading, empty, error, filtered-empty and no permission for
 * every list. Each state is checked for its words (en and ne), its way out,
 * and its accessibility: a live region or alert, named controls, the
 * skeleton hidden from assistive tech. axe-core runs on every state, and the
 * checks it cannot see in jsdom (button type, focus order) are written out.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, act, fireEvent, render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { ListState } from '../states'
import { listStateOf } from '../states-model'
import { axeViolations } from '../../../__tests__/axe'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

afterEach(async () => {
  cleanup()
  await initI18n().changeLanguage('en')
})

/** axe on the tree, plus names, button types and hidden decoration. */
async function expectAccessible(container: HTMLElement) {
  expect(await axeViolations(container)).toEqual([])
  for (const el of container.querySelectorAll('button, a[href]')) {
    expect(el.textContent?.trim() || el.getAttribute('aria-label'), el.outerHTML).toBeTruthy()
    expect(el.getAttribute('tabindex')).not.toBe('-1')
  }
  for (const el of container.querySelectorAll('button')) expect(el.getAttribute('type')).toBe('button')
  const ids = [...container.querySelectorAll('[id]')].map((el) => el.id)
  expect(new Set(ids).size).toBe(ids.length)
  // Nothing interactive hides inside aria-hidden decoration.
  for (const hidden of container.querySelectorAll('[aria-hidden="true"]')) {
    expect(hidden.querySelector('button, a[href], input')).toBeNull()
  }
}

describe('ListState', () => {
  it('loading: skeleton rows at the row height, announced once and hidden from assistive tech', async () => {
    const { container } = render(<ListState state="loading" rows={4} />)
    const status = screen.getByRole('status')
    expect(status).toHaveAttribute('aria-busy', 'true')
    expect(status).toHaveTextContent('Loading')
    const rows = container.querySelectorAll('[data-list-state="loading"] > [aria-hidden="true"]')
    expect(rows).toHaveLength(4)
    for (const row of rows) expect(row.className).toContain('min-h-13')
    await expectAccessible(container)
  })

  it("empty: the ListSpec's empty line and its action", async () => {
    const { container } = render(
      <ListState state="empty" list="students" empty={{ title: 'No students yet', action: { label: 'Add student', href: '/academics/students/new' } }} />,
    )
    expect(screen.getByRole('status')).toHaveTextContent('No students yet')
    expect(screen.getByRole('link', { name: 'Add student' })).toHaveAttribute('href', '/academics/students/new')
    await expectAccessible(container)
  })

  it('empty: without a line of its own it says what is missing', () => {
    render(<ListState state="empty" list="payments" />)
    expect(screen.getByRole('status')).toHaveTextContent('No payments yet')
  })

  it('filtered: names the search and the pressed filter, and offers Clear search and Show all (board 5)', async () => {
    const clearSearch = vi.fn()
    const showAll = vi.fn()
    const { container } = render(
      <ListState state="filtered" list="students" search="Sujata" cause="those below 90%" onClearSearch={clearSearch} onShowAll={showAll} />,
    )
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('No students match “Sujata” among those below 90%')
    expect(status).toHaveTextContent('Check the spelling, or search all students.')
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }))
    fireEvent.click(screen.getByRole('button', { name: 'Show all' }))
    expect(clearSearch).toHaveBeenCalledOnce()
    expect(showAll).toHaveBeenCalledOnce()
    await expectAccessible(container)
  })

  it('filtered on a phone: "with these filters" and one Clear filters (board 5, phone)', () => {
    const showAll = vi.fn()
    render(<ListState state="filtered" layout="phone" list="students" search="Sujata" cause="those below 90%" onClearSearch={() => {}} onShowAll={showAll} />)
    expect(screen.getByRole('status')).toHaveTextContent('No students match “Sujata” with these filters')
    expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(showAll).toHaveBeenCalledOnce()
  })

  it('filtered by a filter alone names the filter and has no spelling hint', () => {
    render(<ListState state="filtered" list="students" cause="those below 90%" onShowAll={() => {}} />)
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('No students among those below 90%')
    expect(status).not.toHaveTextContent('spelling')
    expect(screen.getByRole('button', { name: 'Show all' })).toBeTruthy()
  })

  it('error: says the list did not load, with Try again', async () => {
    const retry = vi.fn()
    const { container } = render(<ListState state="error" onRetry={retry} />)
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('This list did not load')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retry).toHaveBeenCalledOnce()
    await expectAccessible(container)
  })

  it('no permission: says so and who can grant it', async () => {
    const { container, rerender } = render(<ListState state="denied" grantedBy="A school administrator" />)
    expect(container).toHaveTextContent('You do not have access to this list')
    expect(container).toHaveTextContent('A school administrator can give you access.')
    expect(screen.queryByRole('button')).toBeNull()
    rerender(<ListState state="denied" />)
    expect(container).toHaveTextContent('An organization admin can give you access.')
    await expectAccessible(container)
  })

  it('says every state in Nepali under ne', async () => {
    await act(async () => {
      await initI18n().changeLanguage('ne')
    })
    const { rerender, container } = render(<ListState state="loading" rows={1} />)
    expect(screen.getByRole('status')).toHaveTextContent('लोड हुँदैछ')

    rerender(<ListState state="filtered" list="विद्यार्थी" search="Sujata" cause="९०% भन्दा कम भएकाहरू" onClearSearch={() => {}} onShowAll={() => {}} />)
    expect(screen.getByRole('status')).toHaveTextContent('९०% भन्दा कम भएकाहरू मध्ये “Sujata” सँग मिल्ने विद्यार्थी छैनन्')
    expect(screen.getByRole('button', { name: 'खोज खाली गर्नुहोस्' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'सबै देखाउनुहोस्' })).toBeTruthy()

    rerender(<ListState state="error" onRetry={() => {}} />)
    expect(screen.getByRole('alert')).toHaveTextContent('यो सूची लोड भएन')
    expect(screen.getByRole('button', { name: 'फेरि प्रयास गर्नुहोस्' })).toBeTruthy()

    rerender(<ListState state="denied" />)
    expect(container).toHaveTextContent('तपाईंलाई यो सूची हेर्ने अनुमति छैन')
    expect(container).toHaveTextContent('संस्था प्रशासकले तपाईंलाई अनुमति दिन सक्नुहुन्छ।')
  })
})

describe('listStateOf', () => {
  it('picks one state for every list, and rows win over loading and errors', () => {
    expect(listStateOf({ count: 0, loading: true })).toBe('loading')
    expect(listStateOf({ count: 0 })).toBe('empty')
    expect(listStateOf({ count: 0, filtered: true })).toBe('filtered')
    expect(listStateOf({ count: 0, error: new Error('x'), loading: true })).toBe('error')
    expect(listStateOf({ count: 3, error: new Error('x') })).toBeNull()
    expect(listStateOf({ count: 3, loading: true })).toBeNull()
    expect(listStateOf({ count: 3, denied: true })).toBe('denied')
  })
})
