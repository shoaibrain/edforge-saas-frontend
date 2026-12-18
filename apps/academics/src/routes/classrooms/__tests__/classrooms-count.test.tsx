/// <reference types="@testing-library/jest-dom" />
/**
 * T-11: the Classes facts line counts what the list shows: the review
 * school's 13 grades, 18 sections and 438 students, and the two sections
 * (4 B, 7 B) whose attendance is not in today.
 */
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { SetupServerApi } from 'msw/node'
import { initI18n } from '@edforge/i18n'

const ROOT = '../../../../../../test-utils'
const { server } = (await import(/* @vite-ignore */ `${ROOT}/mocks/server`)) as { server: SetupServerApi }
const { academicsScenario } = (await import(/* @vite-ignore */ `${ROOT}/mocks/academics-scenarios`)) as {
  academicsScenario: (name: string) => Parameters<SetupServerApi['use']>
}

const SCHOOL = vi.hoisted(() => '00000001-0000-4000-8000-000000000001')
const TOKEN = vi.hoisted(() => `e30.${btoa(JSON.stringify({ 'custom:tenantId': 'tenant-review' }))}.sig`)
vi.mock('@edforge/auth', () => ({ getIdToken: async () => TOKEN }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn(), useSearch: () => ({}), Navigate: () => null }))
vi.mock('@edforge/abac', async () => {
  const { createContext } = await import('react')
  return {
    usePermission: () => true,
    useResourcePermissions: () => ({ create: true, edit: true }),
    useIsSchoolLead: () => true,
    useAcadFlag: () => false,
    ABACContext: createContext({ user: { globalRole: 'User', assignments: { [SCHOOL]: 'Principal' } }, isFullAccess: false }),
  }
})
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
vi.mock('@edforge/config/school-context-channel', () => ({
  getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' } }),
  onSchoolChange: () => () => undefined,
}))

import { ClassroomsModule } from '../index'

describe('Classes count line', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })

  it('counts the grades, sections, students and classes not marked that the list shows', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-16T04:35:00.000Z'))
    server.use(...academicsScenario('academics-classes-list:default'))
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ClassroomsModule />
      </QueryClientProvider>,
    )
    await screen.findByRole('grid', { name: 'Classes' })
    const facts = screen.getByText('grades', { exact: false }).closest('p')
    expect(facts?.textContent?.replace(/\s+/g, ' ')).toMatch(/^13 grades · 18 sections · 438 students · 2 not marked today/)
    vi.useRealTimers()
  })

  it('shows no zero before the first classroom: the empty state says it (FS-11)', async () => {
    apiGet.mockImplementation(async (url: string) => {
      if (url === '/schools/school-1/academic-years/current') return { yearId: 'y83', name: '2083' }
      if (url === '/academics/sections') return { items: [], hasMore: false, total: 0 }
      throw new Error(`unexpected ${url}`)
    })
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ClassroomsModule />
      </QueryClientProvider>,
    )
    expect(await screen.findByText(/^(Sun|Mon|Tues|Wednes|Thurs|Fri|Satur)day/)).toBeInTheDocument()
    expect(screen.queryByText(/classrooms? ·/)).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Classrooms/ })).not.toHaveTextContent(/\d/)
  })
})
