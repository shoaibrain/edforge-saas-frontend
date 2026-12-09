import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ContactCell } from '../accounts-list-spec'

const t = (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k)

describe('ContactCell (R4B-5)', () => {
  it('names the payer with a call link', () => {
    render(<ContactCell t={t} row={{ contact: { name: 'Sita', relationship: 'mother', phone: '+977 980-000', source: 'contact' } }} />)
    expect(screen.getByText(/contact\.named/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /contact\.call/ })).toHaveAttribute('href', 'tel:+977980000')
  })
  it('says no one can be called when the server sends null, and shows nothing it did not read', () => {
    const { rerender } = render(<ContactCell t={t} row={{ contact: null }} />)
    expect(screen.getByText('accountsList.contact.none')).toBeInTheDocument()
    rerender(<ContactCell t={t} row={{ contact: undefined }} />)
    expect(screen.getByText('—')).toBeInTheDocument()
  })
  it('a payer without a phone has no call link', () => {
    render(<ContactCell t={t} row={{ contact: { name: 'Ram', source: 'guardian' } }} />)
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText('accountsList.contact.noPhone')).toBeInTheDocument()
  })
})
