/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, type AxiosResponse } from 'axios'
import type { ReactNode } from 'react'
import { GuardiansTab } from '../GuardiansTab'

const apiGet = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, params, search: s, ...rest }: { children: ReactNode; to: string; params?: { studentId?: string }; search?: Record<string, string> }) => (
    <a href={`${to.replace('$studentId', params?.studentId ?? '')}${s ? `?${new URLSearchParams(s)}` : ''}`} {...rest}>{children}</a>
  ),
}))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../lib/api', () => ({ api: {}, apiGet: (...a: unknown[]) => apiGet(...a), apiPost: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))

const URL = '/academics/schools/school-1/guardians'
const child = (studentId: string, firstName: string, relationship = 'mother', linkStatus = 'linked') => ({ studentId, guardianId: `g-${studentId}`, firstName, lastName: 'Thapa', currentGradeLevel: '4', relationship, linkStatus })
const bina = { key: 'k1', firstName: 'Bina', lastName: 'Thapa', phone: '9841000001', email: 'guardian.one@example.test', contactMasked: false, linkStatus: 'linked', students: [child('s1', 'Asha'), child('s2', 'Ravi')] }
const hari = { key: 'k2', firstName: 'Hari', lastName: 'Thapa', phone: '*******567', email: 'g***@example.test', contactMasked: true, linkStatus: 'missing', students: [child('s3', 'Kiran', 'father', 'missing')] }
const sita = { key: 'k3', firstName: 'Sita', lastName: 'Rai', phone: '9841000003', contactMasked: false, contactRestricted: true, linkStatus: 'failed', students: [child('s4', 'Mina', 'guardian', 'failed')] }

const envelope = (status: number, data: Record<string, unknown>) =>
  new AxiosError('Refused', 'ERR_BAD_REQUEST', undefined, undefined, { status, data: { statusCode: status, timestamp: '2026-11-24T00:00:00Z', path: URL, ...data } } as AxiosResponse)

type Page = { items: unknown[]; hasMore: boolean; total: number; lastEvaluatedKey?: string }
let pages: (params: Record<string, unknown>) => Page | Error

function tab() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <GuardiansTab />
    </QueryClientProvider>,
  )
}

const listCalls = () => apiGet.mock.calls.filter(([, p]) => (p as { limit?: number }).limit === 50).map(([, p]) => p)

beforeEach(() => {
  apiGet.mockReset()
  pages = (p) => {
    if (p.limit === 1) return { items: [], hasMore: false, total: p.linkStatus === 'missing' ? 4 : p.linkStatus === 'failed' ? 1 : 9 }
    return { items: [bina, hari, sita], hasMore: false, total: 3 }
  }
  apiGet.mockImplementation(async (url: string, params: Record<string, unknown>) => {
    if (url !== URL) throw new Error(`unexpected GET ${url}`)
    const page = pages(params)
    if (page instanceof Error) throw page
    return page
  })
})

describe('GuardiansTab', () => {
  it('lists each contact with their children, contact details and portal link, and counts what to check', async () => {
    tab()
    const table = await screen.findByRole('table', { name: 'Guardians' })
    expect(listCalls()).toEqual([{ limit: 50 }])
    const [binaRow, hariRow, sitaRow] = within(table).getAllByRole('row').slice(1)
    expect(binaRow).toHaveTextContent('Bina Thapa')
    expect(binaRow).toHaveTextContent('9841000001 · guardian.one@example.test')
    expect(within(binaRow).getAllByRole('link').map((l) => [l.textContent, l.getAttribute('href')])).toEqual([
      ['Asha Thapa', '/students/s1?tab=family'],
      ['Ravi Thapa', '/students/s2?tab=family'],
    ])
    expect(binaRow).toHaveTextContent('guardian.link.linked')
    expect(hariRow).toHaveTextContent('guardian.link.missing')
    expect(sitaRow).toHaveTextContent('guardian.contactRestricted')
    expect(sitaRow).toHaveTextContent('guardian.link.failed')
    const hero = screen.getByRole('region', { name: 'Guardians at a glance' })
    await waitFor(() => expect(hero).toHaveTextContent('3listed for the students here'))
    expect(hero).toHaveTextContent('Grouped by contact, so the same person can show twice if their details differ between children')
    await waitFor(() => expect(within(hero).getByRole('button', { name: /not linked/ })).toHaveTextContent('4'))
    expect(within(hero).getByRole('button', { name: /link failed/ })).toHaveTextContent('1')
    expect(screen.getByText('Showing all 3 guardians')).toBeInTheDocument()
  })

  it('shows a masked contact as the server sends it, with the hidden marker', async () => {
    tab()
    const table = await screen.findByRole('table', { name: 'Guardians' })
    const hariRow = within(table).getAllByRole('row')[2]
    expect(hariRow).toHaveTextContent('*******567 · g***@example.test')
    expect(within(hariRow).getByText('guardian.contactHidden')).toBeInTheDocument()
  })

  it('says a masked entry has no contact only through the marker', async () => {
    pages = (p) => (p.limit === 1 ? { items: [], hasMore: false, total: 1 } : { items: [{ ...hari, phone: undefined, email: undefined }], hasMore: false, total: 1 })
    tab()
    const table = await screen.findByRole('table', { name: 'Guardians' })
    const hariRow = within(table).getAllByRole('row')[1]
    expect(within(hariRow).getByText('guardian.contactHidden')).toBeInTheDocument()
    expect(hariRow).not.toHaveTextContent('No phone or email')
  })

  it('pages on with the cursor and the server total', async () => {
    pages = (p) => {
      if (p.limit === 1) return { items: [], hasMore: false, total: 0 }
      return p.cursor === 'c2' ? { items: [sita], hasMore: false, total: 2 } : { items: [bina], hasMore: true, lastEvaluatedKey: 'c2', total: 2 }
    }
    const user = userEvent.setup()
    tab()
    expect(await screen.findByText(/Showing 1 of 2\./)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show more' }))
    expect(await screen.findByText('Sita Rai')).toBeInTheDocument()
    expect(listCalls()).toEqual([{ limit: 50 }, { limit: 50, cursor: 'c2' }])
    expect(screen.getByText('Showing all 2 guardians')).toBeInTheDocument()
  })

  it('searches on the server and filters by portal link from the band', async () => {
    const user = userEvent.setup()
    tab()
    await screen.findByRole('table', { name: 'Guardians' })
    await user.type(screen.getByLabelText('Search guardians'), 'kiran')
    await waitFor(() => expect(listCalls()).toContainEqual({ search: 'kiran', limit: 50 }))
    const hero = screen.getByRole('region', { name: 'Guardians at a glance' })
    await user.click(await within(hero).findByRole('button', { name: /not linked/ }))
    await waitFor(() => expect(listCalls()).toContainEqual({ search: 'kiran', linkStatus: 'missing', limit: 50 }))
  })

  it('says when nothing matches, and clears the filters', async () => {
    pages = (p) => (p.limit === 1 ? { items: [], hasMore: false, total: 3 } : p.search ? { items: [], hasMore: false, total: 0 } : { items: [bina], hasMore: false, total: 1 })
    const user = userEvent.setup()
    tab()
    await screen.findByRole('table', { name: 'Guardians' })
    await user.type(screen.getByLabelText('Search guardians'), 'nobody')
    expect(await screen.findByText('No guardian matches')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(await screen.findByRole('table', { name: 'Guardians' })).toBeInTheDocument()
  })

  it('tells a reader who is not school staff that the directory is for staff', async () => {
    pages = () => envelope(403, { code: 'GUARDIAN_DIRECTORY_STAFF_ONLY', message: 'The guardian directory is visible to school staff' })
    tab()
    expect(await screen.findByText('The guardian directory is for school staff')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('shows a failed load with a retry', async () => {
    let fail = true
    pages = (p) => (p.limit === 1 ? { items: [], hasMore: false, total: 0 } : fail ? envelope(500, { message: 'Internal server error' }) : { items: [bina], hasMore: false, total: 1 })
    const user = userEvent.setup()
    tab()
    expect(await screen.findByText("Guardians couldn't be loaded.")).toBeInTheDocument()
    fail = false
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Bina Thapa')).toBeInTheDocument()
  })
})
