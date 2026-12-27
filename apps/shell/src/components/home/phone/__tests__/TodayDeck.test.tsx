/** The "Take a payment" card's icon carries no currency sign: a Nepali school counts in rupees, never `$`. */
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('@edforge/i18n', async (orig) => ({
  ...(await orig<object>()),
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ne' } }),
}))
vi.mock('@tanstack/react-router', async (orig) => ({ ...(await orig<object>()), useNavigate: () => vi.fn() }))
vi.mock('../../../../lib/shell-context', async (orig) => ({
  ...(await orig<object>()),
  useSettings: () => ({ defaultLocale: 'ne-NP', defaultCurrency: 'NPR', defaultCalendarSystem: 'bikram_sambat', defaultTimeZone: 'Asia/Kathmandu' }),
}))

import { TodayDeck } from '../TodayDeck'

/** The strokes lucide draws a `$` with: the S of `Receipt`, and of `DollarSign`. */
const DOLLAR_STROKES = ['a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4', 'a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7']

describe('TodayDeck: the take-a-payment card', () => {
  it('draws an icon with no dollar sign for a Nepali (NPR) school', () => {
    const { container } = render(<TodayDeck cards={[{ id: 'takePayment', card: { state: 'ready', payments: 0 } }]} abilities={{} as never} />)
    expect(screen.getByText('phoneToday.deck.takePayment.label')).toBeTruthy()
    const strokes = [...container.querySelectorAll('svg path')].map((p) => p.getAttribute('d') ?? '')
    expect(strokes.length).toBeGreaterThan(0)
    for (const dollar of DOLLAR_STROKES) expect(strokes.filter((d) => d.includes(dollar))).toEqual([])
  })
})
