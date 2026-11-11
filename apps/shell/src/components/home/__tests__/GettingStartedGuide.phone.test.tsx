/**
 * GettingStartedGuide on phones (P3): starts collapsed to progress + the
 * next step so the attention pill and KPIs stay on the first screen; the
 * full checklist expands in place. Desktop always shows the checklist.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import type { ReactNode } from 'react'
import { Users, School } from 'lucide-react'
import { GettingStartedGuide } from '../GettingStartedGuide'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, ...props }: { children: ReactNode; to: string; [key: string]: unknown }) => (
    <a href={to} {...props}>{children}</a>
  ),
}))

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      ({
        'homeV2.gettingStarted.next': 'Next step',
        'homeV2.gettingStarted.showSteps': `Show all ${params?.count} steps`,
        'homeV2.gettingStarted.hideSteps': 'Hide steps',
      })[key] ?? key,
  }),
}))

function installMatchMedia(width: number) {
  window.matchMedia = vi.fn((query: string) => {
    const min = query.match(/min-width:\s*(\d+)px/)
    return {
      matches: min ? width >= Number(min[1]) : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }
  }) as unknown as typeof window.matchMedia
}

const ITEMS = [
  { id: 'school', title: 'Create your first school', description: 'd', href: '/settings/schools', icon: School, completed: true, blocked: false },
  { id: 'team', title: 'Invite team members', description: 'd', href: '/settings/people', icon: Users, completed: false, blocked: false },
  { id: 'fees', title: 'Set up fee structures', description: 'd', href: '/finance/fee-structures', icon: Users, completed: false, blocked: false },
]

function renderGuide() {
  return render(
    <GettingStartedGuide items={ITEMS} completedCount={1} totalCount={3} onDismiss={() => {}} />,
  )
}

describe('GettingStartedGuide — phone', () => {
  beforeEach(() => installMatchMedia(375))

  it('starts collapsed to progress + the next step', () => {
    renderGuide()
    expect(screen.getByText('1 of 3 complete')).toBeTruthy()
    const next = document.querySelector('[data-getting-started-next]') as HTMLAnchorElement
    expect(next.textContent).toContain('Invite team members')
    expect(next.getAttribute('href')).toBe('/settings/people')
    // The full checklist is hidden.
    expect(document.getElementById('getting-started-checklist')?.hidden).toBe(true)
    const toggle = screen.getByRole('button', { name: /Show all 3 steps/ })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
  })

  it('expands to the full checklist and collapses again', () => {
    renderGuide()
    fireEvent.click(screen.getByRole('button', { name: /Show all 3 steps/ }))
    expect(document.getElementById('getting-started-checklist')?.hidden).toBe(false)
    expect(screen.getByText('Set up fee structures')).toBeTruthy()
    // The compact next-step row gives way to the checklist's own row.
    expect(document.querySelector('[data-getting-started-next]')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Hide steps/ }))
    expect(document.getElementById('getting-started-checklist')?.hidden).toBe(true)
  })
})

describe('GettingStartedGuide — desktop', () => {
  it('always shows the full checklist, no toggle', () => {
    installMatchMedia(1280)
    renderGuide()
    expect(document.getElementById('getting-started-checklist')?.hidden).toBe(false)
    expect(screen.queryByRole('button', { name: /steps/ })).toBeNull()
  })
})
