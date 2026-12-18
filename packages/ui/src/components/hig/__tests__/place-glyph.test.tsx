import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PlaceGlyph, hasPlaceGlyph } from '../PlaceGlyph'

const IDS = ['today', 'academics', 'people', 'finance', 'fees', 'classes', 'students', 'calendar', 'payments', 'invoices', 'accounts', 'visits', 'messages', 'overview', 'staff', 'leave', 'attendance', 'exams', 'settings'] as const

describe('PlaceGlyph (DK-14)', () => {
  it('draws every place in line at rest and filled where you are', () => {
    for (const id of IDS) {
      const { container, unmount } = render(<PlaceGlyph id={id} />)
      const svg = container.querySelector('svg')!
      expect(svg.getAttribute('aria-hidden')).toBe('true')
      expect(svg.hasAttribute('data-on')).toBe(false)
      expect(svg.querySelector('.ef-dg-rest .ef-dg-l')).not.toBeNull()
      expect(svg.querySelector('.ef-dg-on .ef-dg-f')).not.toBeNull()
      unmount()
    }
    const { container } = render(<PlaceGlyph id="today" on />)
    expect(container.querySelector('svg')!.hasAttribute('data-on')).toBe(true)
  })

  it('gives each glyph its own mask ids, so two on one screen never share a cut-out', () => {
    const { container } = render(
      <>
        <PlaceGlyph id="invoices" />
        <PlaceGlyph id="invoices" on />
      </>,
    )
    const ids = [...container.querySelectorAll('mask')].map((m) => m.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const g of container.querySelectorAll('[mask]')) {
      const ref = g.getAttribute('mask')!.slice(5, -1)
      expect(ids).toContain(ref)
    }
  })

  it('knows which places have a glyph', () => {
    expect(hasPlaceGlyph('accounts')).toBe(true)
    expect(hasPlaceGlyph('agreements')).toBe(false)
  })
})
