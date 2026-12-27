/// <reference types="@testing-library/jest-dom" />
import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import TermsPage from '../TermsPage'

describe('TermsPage', () => {
  afterEach(() => {
    delete (Element.prototype as Partial<Element>).scrollIntoView
    window.history.replaceState(null, '', '/')
  })

  it('lists every section under "On this page"', () => {
    render(<TermsPage />)
    const nav = screen.getByRole('navigation', { name: 'On this page' })
    const links = within(nav).getAllByRole('link')
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(links.map((a) => a.textContent)).toEqual(headings)
    expect(links[0]).toHaveAttribute('href', '#acceptance')
    expect(links[0]).toHaveAttribute('aria-current', 'location')
  })

  it('jumps to a section when its list link is clicked', () => {
    const scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView
    render(<TermsPage />)
    fireEvent.click(screen.getByRole('link', { name: 'Data Ownership' }))
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect(window.location.hash).toBe('#data-ownership')
    expect(screen.getByRole('heading', { name: 'Data Ownership' })).toHaveFocus()
  })
})
