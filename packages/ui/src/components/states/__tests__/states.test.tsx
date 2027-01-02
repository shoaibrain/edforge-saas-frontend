/**
 * FS-11: empty, filtered, loading, error and no-access states, in English and
 * Nepali, with their screen-reader names and the Reduce Motion path.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { Users } from 'lucide-react'
import { initI18n, i18n } from '@edforge/i18n'
import type * as FramerMotion from 'framer-motion'
import enCommon from '../../../../../i18n/src/locales/en/common.json'
import neCommon from '../../../../../i18n/src/locales/ne/common.json'
import { EmptyLine, EmptyListShape, EmptyState, ErrorState, LoadingState, NoAccess, RouteError } from '../index'
import { Skeleton, SkeletonRows } from '../../Skeleton'

const reduced = vi.hoisted(() => ({ value: false }))
vi.mock('framer-motion', async (importOriginal) => {
  const real = await importOriginal<typeof FramerMotion>()
  return { ...real, useReducedMotion: () => reduced.value }
})

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
afterEach(async () => {
  cleanup()
  vi.useRealTimers()
  reduced.value = false
  await i18n.changeLanguage('en')
})

describe('EmptyState (I-6, W-8)', () => {
  it('draws one symbol in the 72px circle, a title-2 sentence, help and the action', () => {
    render(<EmptyState icon={<Users />} title="No students yet" description="Admit students one at a time." action={<button>Admit one student</button>} />)
    expect(screen.getByRole('heading', { level: 2, name: 'No students yet' }).closest('.ef-state')).not.toBeNull()
    const circle = document.querySelector('svg')!.parentElement!
    expect(circle).toHaveClass('ef-state-circle')
    expect(circle).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByRole('button', { name: 'Admit one student' })).toBeInTheDocument()
  })

  it('keeps the list shape around it, with the column heads', () => {
    render(
      <EmptyListShape label="Nothing here yet" columns={['Student', 'Class']}>
        <EmptyState size="inline" title="No students yet" />
      </EmptyListShape>,
    )
    expect(screen.getByRole('region', { name: 'Nothing here yet' })).toHaveTextContent('Student')
  })

  it('names the region by default and writes the leads in the faint rows, hidden from the reader', () => {
    render(
      <EmptyListShape columns={['Class', 'Class teacher']} leads={['Nursery', 'Grade 1', 'Grade 2']}>
        <EmptyState size="inline" title="No classes yet" />
      </EmptyListShape>,
    )
    const region = screen.getByRole('region', { name: 'Nothing here yet' })
    for (const lead of ['Nursery', 'Grade 1', 'Grade 2']) expect(region).toHaveTextContent(lead)
    expect(screen.getByText('Nursery').closest('[aria-hidden="true"]')).not.toBeNull()
  })
})

describe('EmptyLine (R-19)', () => {
  it('says it in one line with no circle and clears the filter', () => {
    const clear = vi.fn()
    render(<EmptyLine action={{ label: 'Clear filters', onClick: clear }}>No students match Grade 9 and Late.</EmptyLine>)
    const line = screen.getByText('No students match', { exact: false })
    expect(line).toHaveTextContent('No students match Grade 9 and Late. Clear filters')
    expect(line.className).not.toMatch(/state-|rounded-full/)
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(clear).toHaveBeenCalledTimes(1)
  })
})

describe('LoadingState (M-14)', () => {
  it('shows nothing for 400ms, then the skeleton, marked busy with a status line', () => {
    vi.useFakeTimers()
    render(<LoadingState label="Loading students"><SkeletonRows rows={3} /></LoadingState>)
    const region = screen.getByRole('status')
    expect(region).toHaveAttribute('aria-busy', 'true')
    expect(region).toHaveTextContent('Loading students')
    expect(region.querySelector('[data-skeleton]')).toBeNull()
    act(() => vi.advanceTimersByTime(399))
    expect(region.querySelector('[data-skeleton]')).toBeNull()
    act(() => vi.advanceTimersByTime(1))
    expect(region.querySelectorAll('[data-skeleton]').length).toBeGreaterThan(0)
  })

  it('never pulses or shimmers', () => {
    const { container } = render(<><Skeleton /><SkeletonRows rows={2} /></>)
    expect(container.innerHTML).not.toMatch(/animate-|shimmer/)
  })

  it('fades in, and does not under Reduce Motion', () => {
    const { container, unmount } = render(<LoadingState delayMs={0} />)
    expect((container.querySelector('[data-loading] > div') as HTMLElement).style.opacity).toBe('0')
    unmount()
    reduced.value = true
    const again = render(<LoadingState delayMs={0} />)
    expect((again.container.querySelector('[data-loading] > div') as HTMLElement).style.opacity).not.toBe('0')
  })
})

describe('ErrorState and RouteError', () => {
  it('blames the connection for a broken page only when the device is offline', () => {
    const { unmount } = render(<RouteError />)
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong on this page.')
    unmount()
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    render(<RouteError />)
    expect(screen.getByRole('alert')).toHaveTextContent('Check your connection and try again.')
    online.mockRestore()
  })

  it('says the page could not open, with Try again and Back', () => {
    const reset = vi.fn()
    const back = vi.fn()
    render(<RouteError reset={reset} onBack={back} />)
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: "This page couldn't open" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(reset).toHaveBeenCalledTimes(1)
    expect(back).toHaveBeenCalledTimes(1)
  })

  it('a page that failed offline tries again by itself, once, when the connection returns', () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const reset = vi.fn()
    render(<RouteError reset={reset} />)
    expect(reset).not.toHaveBeenCalled()
    online.mockReturnValue(true)
    act(() => {
      window.dispatchEvent(new Event('online'))
      window.dispatchEvent(new Event('online'))
    })
    expect(reset).toHaveBeenCalledTimes(1)
    online.mockRestore()
  })

  it('a page that broke while online is left for Try again', () => {
    const reset = vi.fn()
    render(<RouteError reset={reset} />)
    act(() => {
      window.dispatchEvent(new Event('online'))
    })
    expect(reset).not.toHaveBeenCalled()
  })

  it('logs only the error name', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    render(<RouteError error={new TypeError('Sita Gurung 9841000002')} />)
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/Sita|9841/)
    expect(log).toHaveBeenCalledWith('[EdForge] route error', { name: 'TypeError' })
    log.mockRestore()
  })

  it('draws the one Try again for onRetry', () => {
    const retry = vi.fn()
    render(<ErrorState size="page" title="This student's record couldn't open" onRetry={retry} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Check your connection and try again. Nothing you saved is lost.')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retry).toHaveBeenCalledTimes(1)
  })

  it('draws the kit error card: wifi-off in the quiet circle, the sentence, one filled Try again', () => {
    const retry = vi.fn()
    render(<ErrorState title="Couldn't load students" onRetry={retry} />)
    const card = screen.getByRole('alert')
    expect(card).toHaveClass('ef-state')
    expect(card.querySelector('.ef-state-circle svg')).toHaveClass('lucide-wifi-off')
    expect(screen.getByRole('button', { name: 'Try again' })).toHaveClass('ef-btn', 'filled')
  })

  it('has a band form for one part of a page, with the step on its right', () => {
    const retry = vi.fn()
    render(<ErrorState size="inline" title="Couldn't load earlier payments. The rest of Today is up to date." onRetry={retry} />)
    const band = screen.getByRole('alert')
    expect(band).toHaveClass('ef-blockerr')
    expect(band).toHaveTextContent("Couldn't load earlier payments. The rest of Today is up to date.")
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retry).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Try again' })).toHaveClass('plain')
  })

  it('says it in Nepali', async () => {
    await i18n.changeLanguage('ne')
    render(<RouteError />)
    expect(screen.getByRole('button', { name: 'फेरि प्रयास गर्नुहोस्' })).toBeInTheDocument()
  })
})

describe('NoAccess', () => {
  it('names what cannot be opened, who can grant it and one way back', () => {
    render(<NoAccess title="You can't open fee setup" />)
    expect(screen.getByRole('heading', { name: "You can't open fee setup" })).toBeInTheDocument()
    expect(screen.getByText('Ask your principal or an organization admin.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Today' })).toHaveAttribute('href', '/home')
    expect(document.body.textContent).not.toMatch(/403|permission/i)
  })

  it('goes back through the app router on a plain click and leaves a new-tab click to the browser', () => {
    const heard = vi.fn((e: Event) => e.preventDefault())
    window.addEventListener('edforge:navigate', heard)
    render(<NoAccess />)
    const link = screen.getByRole('link', { name: 'Back to Today' })
    const plain = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })
    link.dispatchEvent(plain)
    const newTab = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, metaKey: true })
    link.dispatchEvent(newTab)
    window.removeEventListener('edforge:navigate', heard)
    expect(plain.defaultPrevented).toBe(true)
    expect(heard).toHaveBeenCalledTimes(1)
    expect((heard.mock.calls[0]![0] as CustomEvent<{ to: string }>).detail.to).toBe('/home')
    expect(newTab.defaultPrevented).toBe(false)
  })

  it('calls the given way back instead, still as a link', () => {
    const onClick = vi.fn()
    render(<NoAccess back={{ label: 'Back to the family portal', href: '/parent-portal', onClick }} />)
    const link = screen.getByRole('link', { name: 'Back to the family portal' })
    expect(link).toHaveAttribute('href', '/parent-portal')
    fireEvent.click(link)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it("draws the refused screen's page: its title as the page heading, the refusal under it", () => {
    render(<NoAccess page="Admit a student" title="Only the office admits students" who="Your principal or school admin can admit a student, or give you access." />)
    expect(screen.getByRole('heading', { level: 1, name: 'Admit a student' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Only the office admits students' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Today' })).toHaveAttribute('href', '/home')
  })

  it('says it in Nepali', async () => {
    await i18n.changeLanguage('ne')
    render(<NoAccess />)
    expect(screen.getByRole('heading', { name: 'तपाईं यो पृष्ठ खोल्न सक्नुहुन्न' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'आजमा फर्कनुहोस्' })).toBeInTheDocument()
  })
})

describe('state copy', () => {
  it('has every key in both locales', () => {
    const keys = (o: object, p = ''): string[] =>
      Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${p}${k}.`) : [`${p}${k}`]))
    expect(keys(neCommon.states)).toEqual(keys(enCommon.states))
  })
})

describe('NoAccess drawn with a button', () => {
  it('goes back through a button instead of a link', () => {
    const onClick = vi.fn()
    render(<NoAccess back={{ button: true, onClick }} />)
    expect(screen.queryByRole('link')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /back to today/i }))
    expect(onClick).toHaveBeenCalledTimes(1)
  })
})
