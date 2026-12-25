/// <reference types="@testing-library/jest-dom" />
/** A classroom that couldn't be read says so; only the server's own 404 or 403 says there is no classroom. */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { ClassroomDetailPage } from '../$sectionId'

const read = vi.hoisted(() => ({ fail: undefined as unknown }))
vi.mock('@tanstack/react-router', () => ({
  useParams: () => ({ sectionId: '22222222-2222-2222-2222-222222222222' }),
  useNavigate: () => vi.fn(),
  useSearch: () => ({}),
}))
vi.mock('@edforge/abac', async () => ({
  ...(await vi.importActual<object>('@edforge/abac')),
  useAcadFlag: () => false,
  usePermission: (action: string, resource: string) => action === 'view' && resource === 'scheduling',
  useResourcePermissions: () => ({ view: true, create: false, edit: false, delete: false }),
}))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../lib/api', () => ({
  api: {},
  apiGet: () => Promise.reject(read.fail),
  apiPost: vi.fn(),
  apiPatch: vi.fn(),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
}))

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ClassroomDetailPage />
    </QueryClientProvider>,
  )

describe('a classroom that could not be read', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  afterEach(() => onlineManager.setOnline(true))

  it('says the page did not load, and offers to try again, when the read fails', async () => {
    read.fail = new Error('network')
    show()
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(screen.queryByText('Classroom not found')).toBeNull()
  })

  it('says the same offline', async () => {
    onlineManager.setOnline(false)
    show()
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(screen.queryByText('Classroom not found')).toBeNull()
  })

  it('says there is no such classroom when the server says so', async () => {
    read.fail = { response: { status: 404, data: {} } }
    show()
    expect(await screen.findByText('Classroom not found')).toBeInTheDocument()
  })
})
