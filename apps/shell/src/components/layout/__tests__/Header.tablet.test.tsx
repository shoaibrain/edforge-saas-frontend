/**
 * The desktop header: wayfinding only (Round 4 C-01: no greeting, Today
 * names the day itself), and the sidebar toggle (C-10).
 */
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('../SchoolSwitcher', () => ({ SchoolSwitcher: () => null }))
vi.mock('../Breadcrumbs', () => ({ Breadcrumbs: () => <nav aria-label="Breadcrumb navigation" /> }))
vi.mock('../UserMenu', () => ({ UserMenu: () => null }))
vi.mock('../../search/GlobalSearch', () => ({ SearchField: () => null }))

import { Header } from '../Header'

describe('the header (Round 4 C-01)', () => {
  it('shows the breadcrumbs, never a greeting', () => {
    render(<Header rail />)
    expect(screen.getByRole('navigation', { name: 'Breadcrumb navigation' })).toBeInTheDocument()
    expect(screen.queryByText(/^Good (morning|afternoon|evening)/)).not.toBeInTheDocument()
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
