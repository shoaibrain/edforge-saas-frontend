/**
 * Credit left to apply (#1054): the band says so when granted credit is not
 * yet used, and stays quiet when none is left or the figures are loading.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { CreditNotesBand } from '../CreditNotesBand'

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (key: string, o?: Record<string, unknown>) => (o?.amount ? `${key} ${o.amount}` : key),
    i18n: { language: 'en' },
  }),
}))

const band = { active: 2, students: 2, upcoming: 0, left: 22700, granted: 22700, applied: 0, invoices: 0, fullyApplied: 0, ended: 0 }
const money = (n: number) => `NPR ${n}`

afterEach(cleanup)

describe('CreditNotesBand: credit not applied yet', () => {
  it('does not say to open a note when this person has no Apply', () => {
    render(<CreditNotesBand band={band} todayLabel="today" applies={false} money={(n) => `NPR ${n}`} loading={false} partial={false} />)
    expect(screen.getByText('creditNotes.band.left.unapplied NPR 22700')).toBeTruthy()
  })

  it('nudges to apply the credit that is left', () => {
    render(<CreditNotesBand band={band} todayLabel="today" applies money={money} loading={false} partial={false} />)
    expect(screen.getByText('creditNotes.band.left.nudge NPR 22700')).toBeInTheDocument()
  })

  it('says nothing when no credit is left', () => {
    render(<CreditNotesBand band={{ ...band, left: 0, applied: 22700 }} todayLabel="today" applies money={money} loading={false} partial={false} />)
    expect(screen.queryByText(/left\.nudge/)).toBeNull()
  })

  it('says nothing while the figures load', () => {
    render(<CreditNotesBand band={band} todayLabel="today" applies money={money} loading partial={false} />)
    expect(screen.queryByText(/left\.nudge/)).toBeNull()
  })
})
