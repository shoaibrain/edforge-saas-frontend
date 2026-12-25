import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ContactCell } from '../accounts-list-spec'

const reach = vi.hoisted(() => ({ may: 'allowed' }))
vi.mock('@edforge/finance-services', async (load) => ({ ...(await load<object>()), useChildReach: () => () => reach.may }))

const account = { studentId: 's1' } as never

const t = (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k)

describe('ContactCell (R4B-5)', () => {
  it('names the payer with a call link', () => {
    render(<ContactCell t={t} row={{ account, contact: { name: 'Sita', relationship: 'mother', phone: '+977 980-000', source: 'contact' } }} />)
    expect(screen.getByText(/contact\.named/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /contact\.call/ })).toHaveAttribute('href', 'tel:+977980000')
  })
  it('says no one can be called when the server sends null, and shows nothing it did not read', () => {
    const { rerender } = render(<ContactCell t={t} row={{ account, contact: null }} />)
    expect(screen.getByText('accountsList.contact.none')).toBeInTheDocument()
    rerender(<ContactCell t={t} row={{ account, contact: undefined }} />)
    expect(screen.getByText('—')).toBeInTheDocument()
  })
  it('a payer without a phone has no call link', () => {
    render(<ContactCell t={t} row={{ account, contact: { name: 'Ram', source: 'guardian' } }} />)
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText('accountsList.contact.noPhone')).toBeInTheDocument()
  })
  it('offers no number when a brother or sister is marked "no contact", or one can\'t be checked', () => {
    for (const [may, word] of [['restricted', 'restricted'], ['unchecked', 'askOffice']] as const) {
      reach.may = may
      const { unmount } = render(<ContactCell t={t} row={{ account, contact: { name: 'Sita', phone: '+977 980-000', source: 'contact' } }} />)
      expect(screen.queryByRole('link')).toBeNull()
      expect(screen.queryByText('+977 980-000')).toBeNull()
      expect(screen.getByText(`accountsList.contact.${word}`)).toBeInTheDocument()
      unmount()
    }
    reach.may = 'allowed'
  })
})
