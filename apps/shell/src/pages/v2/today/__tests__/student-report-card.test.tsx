/** A student's Today and the published report card: it leads there, and never claims none unread. */
import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { StudentPage } from '../StudentPage'

const state = vi.hoisted(() => ({ cards: {} as { data?: unknown; isError?: boolean }, rows: [] as unknown[] }))

vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }) }))
vi.mock('@edforge/date-utils', () => ({
  formatSchoolDate: () => 'Jan 5',
  addIsoDays: () => '2027-02-14',
  localDigits: (v: string) => v,
  schoolToday: () => '2027-02-10',
}))
vi.mock('@edforge/ui', () => ({
  useOnlineStatus: () => true,
  ErrorState: ({ title }: { title: string }) => <p>{title}</p>,
  OfflineBanner: () => null,
  OverviewBell: () => null,
  OverviewPair: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  OverviewSection: ({ title, link, foot, rows, error, children }: { title: string; foot?: { href: string | null }; link?: { href: string | null }; rows?: { key: string; title: string; href?: string | null }[]; error?: React.ReactNode; children?: React.ReactNode }) => (
    <section aria-label={title}>
      {(link ?? foot)?.href ? <a href={(link ?? foot)!.href!}>see all</a> : null}
      {rows?.map((r) => <a key={r.key} href={r.href ?? ''}>{r.title}</a>)}
      {error}
      {children}
    </section>
  ),
  OverviewTask: () => null,
  Skeleton: () => null,
  SkeletonRow: () => null,
}))
vi.mock('@edforge/api-client/features', () => ({ useFeatureSwitches: () => ({ isOn: () => false }) }))
vi.mock('@edforge/abac', () => ({ useAcadFlag: () => false }))
vi.mock('@edforge/config/dock-place', () => ({ useFramePage: () => undefined }))
vi.mock('../../../../hooks/usePortalScores', () => ({ usePublishedCards: () => ({ isError: false, ...state.cards }) }))
vi.mock('../../../../hooks/useStudentIdentity', () => ({ useStudentIdentity: () => ({ studentId: 'me', isLoading: false, error: null, refetch: vi.fn() }) }))
vi.mock('../../../../hooks/useSchoolZone', () => ({ useSchoolZone: () => ({ zone: 'America/Denver', unread: false }) }))
vi.mock('../../../../hooks/useHomeGreeting', () => ({ useHomeGreeting: () => ({ date: 'Wednesday' }) }))
vi.mock('../../PageTitle', () => ({ PageTitle: () => null }))
vi.mock('../useSchoolClock', () => ({ useSchoolClock: () => '10:00' }))
vi.mock('../useMyRoom', () => ({ useMyRoom: () => ({}) }))
vi.mock('../useTermName', () => ({ useTermName: () => undefined, useTerms: () => ({ data: [] }) }))
vi.mock('../NoSchool', () => ({ NoSchool: () => null }))
vi.mock('../useStudentToday', () => ({
  useStudentToday: () => ({ day: { state: 'no-school' }, due: { state: 'loading' }, scores: { state: 'ready', rows: state.rows } }),
}))

const draw = () => render(<StudentPage schoolId="school" href={() => null} />)
const link = (name: string) => screen.queryByRole('link', { name })

beforeEach(() => { state.cards = {}; state.rows = [] })

describe('a student’s Today and the published report card', () => {
  it('lists the card, and See all opens it', () => {
    state.cards = { data: { items: [{ cardId: 'c1', publishedAt: '2027-01-05T10:00:00Z' }] } }
    draw()
    expect(link('myScores.card')?.getAttribute('href')).toBe('/academics/exams/mine')
    expect(link('see all')?.getAttribute('href')).toBe('/academics/exams/mine')
    expect(screen.queryByText('studentToday.noScores')).toBeNull()
  })

  it('keeps See all on the record, with attendance and grades, when there are marks to list', () => {
    state.rows = [{ key: 'm', title: 'Math' }]
    state.cards = { data: { items: [{ cardId: 'c1', publishedAt: '2027-01-05T10:00:00Z' }] } }
    draw()
    expect(link('see all')?.getAttribute('href')).toBe('/student-portal')
  })

  it('says there are no final marks once no card is published', () => {
    state.cards = { data: { items: [] } }
    draw()
    expect(screen.getByText('studentToday.noScores')).toBeTruthy()
    expect(link('see all')?.getAttribute('href')).toBe('/student-portal')
  })

  it('claims nothing when the school has not opened report cards', () => {
    state.cards = { data: null }
    draw()
    expect(screen.queryByText('studentToday.noScores')).toBeNull()
    expect(link('myScores.card')).toBeNull()
    expect(screen.queryByText('myScores.cardsError')).toBeNull()
  })

  it('says the report cards could not load', () => {
    state.cards = { isError: true }
    draw()
    expect(screen.getByText('myScores.cardsError')).toBeTruthy()
    expect(screen.queryByText('studentToday.noScores')).toBeNull()
  })
})
