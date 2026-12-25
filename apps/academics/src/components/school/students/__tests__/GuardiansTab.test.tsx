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

const URL = '/academics/schools/school-1/contacts'
const assoc = (studentId: string, studentName: string, relation = 'mother', portalAccess = 'linked', contactRestricted = false) => ({ studentId, studentName, gradeLevel: '4', guardianId: `g-${studentId}`, relation, isPrimary: true, legalGuardian: true, canPickup: true, contactRestricted, portalAccess })
const person = (o: Record<string, unknown>) => ({ source: 'contact', phones: [], emails: [], contactMasked: false, familyIds: [], version: 1, ...o })
const bina = person({ key: 'k1', contactId: 'c1', firstName: 'Bina', lastSurname: 'Thapa', loginUserId: 'u1', phones: [{ telephoneNumber: '9841000001', orderOfPriority: 1 }], emails: [{ electronicMailAddress: 'guardian.one@example.test', primaryEmailAddressIndicator: true }], studentAssociations: [assoc('s1', 'Asha Thapa'), assoc('s2', 'Ravi Thapa')] })
const hari = person({ key: 'k2', contactId: 'c2', firstName: 'Hari', lastSurname: 'Thapa', contactMasked: true, phones: [{ telephoneNumber: '*******567', orderOfPriority: 1 }], emails: [{ electronicMailAddress: 'g***@example.test', primaryEmailAddressIndicator: true }], studentAssociations: [assoc('s3', 'Kiran Thapa', 'father', 'missing')] })
// Not yet back-filled into a Contact: listed like anyone else, marked, never an error.
const sita = person({ key: 'k3', source: 'projection', firstName: 'Sita', lastSurname: 'Rai', phones: [{ telephoneNumber: '9841000003', orderOfPriority: 1 }], studentAssociations: [assoc('s4', 'Mina Rai', 'guardian', 'failed', true)] })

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

const listCalls = () => apiGet.mock.calls.filter(([, p]) => (p as { limit?: number; mode?: string }).limit === 50 && !(p as { mode?: string }).mode).map(([, p]) => p)

beforeEach(() => {
  apiGet.mockReset()
  pages = (p) => {
    if (p.limit === 1) return { items: [], hasMore: false, total: p.missingPhone === 'true' ? 4 : p.portalLink === 'unlinked' ? 2 : 9 }
    if (p.mode === 'candidateMatches') return { items: [bina, hari, sita], hasMore: false, total: 3, candidateMatches: [{ reason: 'phone', keys: ['k3', 'k1'] }] }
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
  it('lists each contact with their children, contact details and portal link, and counts what to fix', async () => {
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
    expect(sitaRow).not.toHaveTextContent('9841000003')
    expect(sitaRow).not.toHaveTextContent('No phone or email')
    expect(sitaRow).toHaveTextContent('guardian.link.failed')
    expect(sitaRow).toHaveTextContent('Not yet a contact')
    expect(sitaRow).toHaveAttribute('data-source', 'projection')
    const hero = screen.getByRole('region', { name: 'Guardians at a glance' })
    await waitFor(() => expect(hero).toHaveTextContent('3listed for the students here'))
    expect(hero).toHaveTextContent('Grouped by contact, so the same person can show twice if their details differ between children')
    await waitFor(() => expect(within(hero).getByRole('button', { name: /with no phone/ })).toHaveTextContent('4'))
    expect(within(hero).getByRole('button', { name: /not on the portal/ })).toHaveTextContent('2')
    await waitFor(() => expect(within(hero).getByRole('button', { name: /possible duplicate/ })).toHaveTextContent('1'))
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
    pages = (p) => (p.limit === 1 ? { items: [], hasMore: false, total: 1 } : { items: [{ ...hari, phones: [], emails: [] }], hasMore: false, total: 1 })
    tab()
    const table = await screen.findByRole('table', { name: 'Guardians' })
    const hariRow = within(table).getAllByRole('row')[1]
    expect(within(hariRow).getByText('guardian.contactHidden')).toBeInTheDocument()
    expect(hariRow).not.toHaveTextContent('No phone or email')
  })

  it('pages on with the cursor and the server total', async () => {
    pages = (p) => {
      if (p.limit === 1 || p.mode) return { items: [], hasMore: false, total: 0 }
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

  it('searches on the server and filters by what to fix from the band', async () => {
    const user = userEvent.setup()
    tab()
    await screen.findByRole('table', { name: 'Guardians' })
    await user.type(screen.getByLabelText('Search guardians'), 'kiran')
    await waitFor(() => expect(listCalls()).toContainEqual({ search: 'kiran', limit: 50 }))
    const hero = screen.getByRole('region', { name: 'Guardians at a glance' })
    await user.click(await within(hero).findByRole('button', { name: /with no phone/ }))
    await waitFor(() => expect(listCalls()).toContainEqual({ search: 'kiran', missingPhone: 'true', limit: 50 }))
    await user.click(within(hero).getByRole('button', { name: /not on the portal/ }))
    await waitFor(() => expect(listCalls()).toContainEqual({ search: 'kiran', portalLink: 'unlinked', limit: 50 }))
  })

  it('keeps the box and the rows while a search typed letter by letter loads', async () => {
    const user = userEvent.setup()
    tab()
    await screen.findByRole('table', { name: 'Guardians' })
    const box = screen.getByRole('searchbox')
    let answer: (page: Page) => void = () => {}
    apiGet.mockImplementation(async (_url: string, params: Record<string, unknown>) =>
      params.search ? new Promise<Page>((resolve) => (answer = resolve)) : pages(params),
    )
    await user.type(box, 'hari')
    await waitFor(() => expect(listCalls()).toContainEqual({ search: 'hari', limit: 50 }))
    expect(listCalls()).toHaveLength(2)
    expect(screen.getByRole('searchbox')).toBe(box)
    expect(box).toHaveFocus()
    expect(box).toHaveValue('hari')
    expect(screen.getByRole('table', { name: 'Guardians' })).toHaveTextContent('Bina Thapa')
    answer({ items: [hari], hasMore: false, total: 1 })
    await waitFor(() => expect(screen.getByRole('table', { name: 'Guardians' })).not.toHaveTextContent('Bina Thapa'))
  })

  it('possible duplicates list the paired contacts side by side, and nobody else', async () => {
    const user = userEvent.setup()
    tab()
    const hero = await screen.findByRole('region', { name: 'Guardians at a glance' })
    await user.click(await within(hero).findByRole('button', { name: /possible duplicate/ }))
    await waitFor(() => expect(within(screen.getByRole('table', { name: 'Guardians' })).getAllByRole('row').slice(1).map((r) => r.querySelector('b')?.textContent)).toEqual(['Sita Rai', 'Bina Thapa']))
  })

  it('says when nothing matches, and clears the filters', async () => {
    pages = (p) => (p.limit === 1 || p.mode ? { items: [], hasMore: false, total: 3 } : p.search ? { items: [], hasMore: false, total: 0 } : { items: [bina], hasMore: false, total: 1 })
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
    pages = (p) => (p.limit === 1 || p.mode ? { items: [], hasMore: false, total: 0 } : fail ? envelope(500, { message: 'Internal server error' }) : { items: [bina], hasMore: false, total: 1 })
    const user = userEvent.setup()
    tab()
    expect(await screen.findByText("Guardians couldn't be loaded.")).toBeInTheDocument()
    fail = false
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Bina Thapa')).toBeInTheDocument()
  })
})
