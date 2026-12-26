import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { PayerPhone } from '../PayerPhone'

const reach = vi.hoisted(() => ({ may: 'allowed' }))
vi.mock('@edforge/finance-services', () => ({ useChildReach: () => () => reach.may }))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: () => 'school-1' }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }))

const draw = () => render(<PayerPhone studentId="s1" className="" contact={{ name: 'Sita', phone: '+977 980-000', source: 'contact' }} />)

describe('PayerPhone', () => {
  it('is a call link when the family allows it', () => {
    reach.may = 'allowed'
    draw()
    expect(screen.getByRole('link', { name: 'accountsList.contact.call' })).toHaveAttribute('href', 'tel:+977980000')
  })

  it.each([
    ['restricted', 'accountsList.contact.restricted'],
    ['unchecked', 'accountsList.contact.askOffice'],
    ['unknown', ''],
  ])('gives no number when %s', (may, word) => {
    reach.may = may
    const { container } = draw()
    expect(screen.queryByRole('link')).toBeNull()
    expect(container.textContent).toBe(word)
  })
})
