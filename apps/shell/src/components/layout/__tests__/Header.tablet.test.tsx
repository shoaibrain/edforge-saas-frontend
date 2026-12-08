/**
 * iPad portrait (768–1023 px) keeps the desktop shell (L-06, reduced scope):
 * the header's greeting reads at 15 px, the date at 13 px, the breadcrumbs at
 * 15 px with 44 px links, and the avatar is a 44 px target.
 */
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

const state = vi.hoisted(() => ({ home: true }))

vi.mock('../../../stores/home.store', () => ({
  useHomeStore: (selector: (s: unknown) => unknown) => selector({ isHomeV2Active: state.home }),
}))
vi.mock('../../../hooks/useHomeGreeting', () => ({
  useHomeGreeting: () => ({ greeting: 'Good evening, Shoaib', date: 'Tuesday, 16 Mangsir 2083' }),
}))
vi.mock('../SchoolSwitcher', () => ({ SchoolSwitcher: () => null }))
vi.mock('../Breadcrumbs', () => ({ Breadcrumbs: () => <nav aria-label="Breadcrumb navigation" /> }))
vi.mock('../UserMenu', () => ({ UserMenu: () => null }))

import { Header } from '../Header'

describe('desktop header at tablet width (L-06)', () => {
  it('raises the greeting to 15px and the date to 13px between 768 and 1023 px only', () => {
    render(<Header rail />)
    expect(screen.getByText('Good evening, Shoaib')).toHaveClass('text-[13.5px]', 'md:max-lg:text-[0.9375rem]')
    expect(screen.getByText('Tuesday, 16 Mangsir 2083')).toHaveClass('text-xs', 'md:max-lg:text-[0.8125rem]')
  })
})

describe('the desktop sidebar toggle (Round 4 C-10)', () => {
  it('names the action and its state, and calls back on press', async () => {
    const { fireEvent } = await import('@testing-library/react')
    const onToggle = vi.fn()
    const { rerender } = render(<Header sidebar={{ collapsed: false, onToggle }} />)
    const button = screen.getByRole('button', { name: 'sidebarToggle.hide' })
    expect(button).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(button)
    expect(onToggle).toHaveBeenCalledTimes(1)
    rerender(<Header rail sidebar={{ collapsed: true, onToggle }} />)
    expect(screen.getByRole('button', { name: 'sidebarToggle.show' })).toHaveAttribute('aria-expanded', 'false')
  })

  it('a tablet header has no toggle', () => {
    render(<Header rail />)
    expect(screen.queryByRole('button', { name: /sidebarToggle/ })).not.toBeInTheDocument()
  })
})
