/**
 * In Nepali the Credit notes and Review repeats bands write every count in
 * Devanagari, like the money beside them, and the day label too; English
 * output does not change.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { CreditNotesBand } from '../CreditNotesBand'
import { RepeatsBand } from '../../repeats/RepeatsBand'
import type { RepeatsReview } from '../../repeats/repeats-view'
import { dayLabel } from '../../../../lib/finance'

const h = vi.hoisted(() => ({ language: 'ne' }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (key: string, o?: Record<string, unknown>) => {
      const values = (o?.replace ?? o) as Record<string, unknown> | undefined
      return values ? `${key} ${Object.values(values).join(' ')}` : key
    },
    i18n: { language: h.language },
  }),
}))

const band = { active: 2, students: 2, upcoming: 0, left: 34000, granted: 50000, applied: 16000, invoices: 3, fullyApplied: 1, ended: 0 }
const review = { pairs: [], students: 28, extras: 118, cancellable: [], held: { paid: 0, otherFees: 0, approver: 0 }, copyFees: new Map() } as unknown as RepeatsReview

afterEach(cleanup)

describe('Nepali digits on Finance bands', () => {
  it('writes the Credit notes counts and day in Devanagari', () => {
    h.language = 'ne'
    render(<CreditNotesBand band={band} todayLabel={dayLabel('2026-11-24', 'bs', 'ne')} money={() => 'रू ३४,०००'} applies loading={false} partial={false} />)
    const region = screen.getByRole('region', { name: 'creditNotes.title' })
    expect(within(region).getByText('२')).toBeTruthy()
    expect(within(region).getByText(/creditNotes\.band\.active\.students २$/)).toBeTruthy()
    expect(within(region).getByText(/८ मंसिर २०८३/)).toBeTruthy()
    expect(within(region).queryByText(/\d/)).toBeNull()
  })

  it('writes the Review repeats counts and year in Devanagari', () => {
    h.language = 'ne'
    render(<RepeatsBand review={review} years={[]} yearId="y" yearName="२०८३" onYear={() => undefined} money={(n) => String(n)} loading={false} />)
    const region = screen.getByRole('region', { name: 'repeatsPage.title' })
    expect(within(region).getByText('२८')).toBeTruthy()
    expect(within(region).getByText(/repeatsPage\.band\.students\.copies ११८/)).toBeTruthy()
    expect(within(region).getByText('repeatsPage.band.head २०८३')).toBeTruthy()
  })

  it('keeps English as it was', () => {
    h.language = 'en'
    render(<CreditNotesBand band={band} todayLabel={dayLabel('2026-11-24', 'bs', 'en')} money={(n) => `Rs ${n}`} applies loading={false} partial={false} />)
    const region = screen.getByRole('region', { name: 'creditNotes.title' })
    expect(within(region).getByText('2')).toBeTruthy()
    expect(within(region).getByText(/8 Mangsir 2083/)).toBeTruthy()
  })
})
