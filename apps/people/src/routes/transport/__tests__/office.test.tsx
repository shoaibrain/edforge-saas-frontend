import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ search: {} as { view?: string } }))
vi.mock('@tanstack/react-router', async (orig) => ({ ...(await orig<object>()), useSearch: () => m.search }))
vi.mock('../gate', () => ({ default: () => <p>gate</p> }))
vi.mock('../trips', () => ({ default: () => <p>trips</p> }))

import TransportOfficeRoute from '../office'

describe('TransportOfficeRoute', () => {
  it('shows trips today, and boarding at the gate as its view', () => {
    const { rerender } = render(<TransportOfficeRoute />)
    expect(screen.getByText('trips')).toBeInTheDocument()
    m.search = { view: 'gate' }
    rerender(<TransportOfficeRoute />)
    expect(screen.getByText('gate')).toBeInTheDocument()
  })
})
