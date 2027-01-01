import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('@edforge/ui', async (orig) => ({ ...(await orig<object>()), useOnlineStatus: () => true }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ i18n: { language: 'en' }, t: (key: string) => key.split('.').pop() }) }))

import { NightCard } from '../NightCard'
import type { NightCheck } from '../../../pages/v2/today/useNightCheck'

const buses = [
  { key: 'left-1', kind: 'left' as const, title: 'A student may still be on a bus', sub: '' },
  { key: 'help-1', kind: 'help' as const, title: 'A driver asked for help', sub: '' },
]
const night = { on: true, settled: true, today: '2027-02-10', lastNight: '2027-02-09', missing: [], notTaken: [{ residenceId: 'r1', residenceName: 'North house', residents: 3 }] } as unknown as NightCheck

describe('the bus alerts on a leader’s Today', () => {
  it('stands above a residence with no attendance, a student on board first', () => {
    render(<NightCard night={night} buses={buses} busHref="/people/transport" />)
    expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual([buses[0].title, buses[1].title, 'noneTitle'])
  })

  it('shows where the school has no residence', () => {
    render(<NightCard night={{ ...night, on: false }} buses={buses} />)
    expect(screen.getAllByRole('heading')).toHaveLength(2)
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })
})
