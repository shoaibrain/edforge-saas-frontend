/**
 * `/schools` on every width (S12-01, R4-6): what each layout and person
 * gets. The hub replaces the old tablet and desktop redirect to Settings ›
 * Organization, which now keeps the organization's settings only.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { School } from '@edforge/types'
import { schoolRow } from '@/test/personas'

const state = vi.hoisted(() => ({
  layout: 'desktop' as string,
  isTenantAdmin: true,
  isLoading: false,
  schools: [] as School[],
}))

// The older hub: drawn with the v2 frame off, and above ten schools.
vi.mock('../../config/nav-v2', () => ({ v2FrameOn: () => false }))
vi.mock('../v2/schools/AllSchools', () => ({ AllSchools: () => null }))
vi.mock('../../hooks/useSchoolPulses', () => ({ HUB_FIGURES_MAX: 10 }))
vi.mock('@tanstack/react-router', () => ({
  Navigate: ({ to }: { to: string }) => <p data-testid="redirect">{to}</p>,
}))
vi.mock('@edforge/ui', () => ({
  MobilePageFrame: ({ state: frame }: { state?: string }) => <p data-testid="frame">{frame}</p>,
  useBreakpoint: () => state.layout,
}))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }))
vi.mock('../../hooks/useSchoolChoices', () => ({
  useSchoolChoices: () => ({
    schools: state.schools,
    activeSchool: state.schools[0],
    isTenantAdmin: state.isTenantAdmin,
    isLoading: state.isLoading,
  }),
}))
vi.mock('../../components/schools/phone/SchoolsHub', () => ({ SchoolsHub: () => <p data-testid="page">phone hub</p> }))
vi.mock('../../components/schools/phone/OneSchool', () => ({ OneSchool: () => <p data-testid="page">your school</p> }))
vi.mock('../../components/schools/wide/WideSchoolsHub', () => ({
  WideSchoolsHub: () => <p data-testid="page">wide hub</p>,
  BandSkeleton: () => <p role="status">loading</p>,
}))

import SchoolsPage from '../SchoolsPage'

const TWO = [schoolRow('scoggins'), schoolRow('goldenGate')]
const ONE = [schoolRow('scoggins')]

/** What `/schools` draws or where it sends, for a layout, a role and a number of schools. */
function at(layout: string, schools: School[], isTenantAdmin = true): string {
  Object.assign(state, { layout, schools, isTenantAdmin, isLoading: false })
  const { unmount } = render(<SchoolsPage />)
  const page = screen.queryByTestId('page')?.textContent
  const to = screen.queryByTestId('redirect')?.textContent
  unmount()
  return page ?? `→ ${to}`
}

afterEach(() => vi.clearAllMocks())

describe('/schools (S12-01)', () => {
  it('routes every layout, role and school count', () => {
    const table = Object.fromEntries(
      ['phone', 'tablet', 'desktop'].map((layout) => [
        layout,
        { two: at(layout, TWO), one: at(layout, ONE), none: at(layout, []), staff: at(layout, TWO, false) },
      ]),
    )
    expect(table).toEqual({
      phone: { two: 'phone hub', one: 'your school', none: '→ /settings/organization/schools/new', staff: '→ /home' },
      tablet: { two: 'wide hub', one: '→ /settings/school', none: '→ /settings/organization/schools/new', staff: '→ /home' },
      desktop: { two: 'wide hub', one: '→ /settings/school', none: '→ /settings/organization/schools/new', staff: '→ /home' },
    })
  })

  it('never sends anyone to Settings › Organization (the exit measurement)', () => {
    for (const layout of ['phone', 'tablet', 'desktop']) {
      for (const schools of [TWO, ONE, []]) {
        expect(at(layout, schools)).not.toBe('→ /settings/organization')
      }
    }
  })

  it('waits for the schools before choosing', () => {
    Object.assign(state, { layout: 'desktop', schools: [], isLoading: true, isTenantAdmin: true })
    render(<SchoolsPage />)
    expect(screen.queryByTestId('redirect')).not.toBeInTheDocument()
    expect(screen.queryByTestId('page')).not.toBeInTheDocument()
    // Not a blank page: the hub's loading state shows (HQ audit).
    expect(screen.getByRole('status')).toBeInTheDocument()
  })
})
