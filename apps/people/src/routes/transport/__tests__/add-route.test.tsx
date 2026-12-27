/** Add a route: a name and at least one named stop, sent in the order typed. */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'
import { AsPersona } from '../../../__tests__/as-persona'

const m = vi.hoisted(() => ({ create: vi.fn(), navigate: vi.fn(), put: vi.fn(), assignment: vi.fn() }))
vi.mock('@edforge/api-client', async (orig) => ({ ...(await orig<Record<string, unknown>>()), apiGet: m.assignment }))
vi.mock('../../../components/care-transport/GoHome', () => ({ GoHome: () => <p>went to /home</p> }))
vi.mock('@edforge/api-client/hooks', () => ({
  useBuses: () => ({ data: { items: [] } }),
  useStaffList: () => ({ rows: [] }),
  usePutOnRoute: () => ({ mutateAsync: m.put, isPending: false }),
  useStudentList: () => ({ state: 'ready', rows: [{ studentId: 'k1', firstName: 'Ethan', lastName: 'Carter' }] }),
  useCreateRoute: () => ({ mutateAsync: m.create, isError: false, isPending: false }),
}))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-hill' }))
vi.mock('@tanstack/react-router', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  Navigate: () => null,
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  useNavigate: () => m.navigate,
}))
vi.mock('@edforge/abac', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAcadFlag: () => true }))
vi.mock('@edforge/api-client/features', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useFeatureSwitches: () => ({ status: 'ready', isOn: () => false }) }))
vi.mock('@edforge/ui', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useTaskFrame: () => false, useConfirm: () => ({ confirm: async () => true, sheet: null }) }))

import AddRouteRoute from '../add-route'

const open = (persona: 'TenantAdmin' | 'Principal' = 'TenantAdmin') =>
  render(
    <AsPersona persona={persona} schoolId="school-hill">
      <AddRouteRoute />
    </AsPersona>,
  )

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

describe('Add a route', () => {
  it('sends the name and its stops', async () => {
    m.create.mockResolvedValue({ routeId: 'r4' })
    open()
    expect(screen.getByRole('button', { name: 'Add the route' })).toBeDisabled()
    await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'Birch Lane')
    await userEvent.type(screen.getByLabelText('Stop 1'), 'Birch Lane plaza')
    await userEvent.type(screen.getByLabelText('Morning pickup'), '07:45')
    await userEvent.click(screen.getByRole('button', { name: 'Add a stop' }))
    await userEvent.type(screen.getByLabelText('Landmark', { selector: '#stop-1-landmark' }), 'By the bank')
    await userEvent.click(screen.getByRole('button', { name: 'Add Birch Lane' }))
    expect(m.create).toHaveBeenCalledWith({ name: 'Birch Lane', stops: [{ stopId: 'stop-1', name: 'Birch Lane plaza', landmark: 'By the bank', pickupTime: '07:45' }] })
    expect(m.navigate).toHaveBeenCalledWith(expect.objectContaining({ params: { routeId: 'r4' } }))
  })

  it('puts the children picked by name on the new route, at their stop', async () => {
    m.create.mockResolvedValue({ routeId: 'r5' })
    m.assignment.mockResolvedValue({ assignment: null })
    m.put.mockResolvedValue({})
    open()
    await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'Birch Lane')
    await userEvent.type(screen.getByLabelText('Stop 1'), 'Birch Lane plaza')
    await userEvent.type(screen.getByRole('searchbox', { name: 'Find a student by name' }), 'Eth')
    await userEvent.click(screen.getByRole('button', { name: 'Put Ethan Carter on at Birch Lane plaza' }))
    await userEvent.click(screen.getByRole('button', { name: 'Add Birch Lane' }))
    expect(m.put).toHaveBeenCalledWith({ studentId: 'k1', routeId: 'r5', pickupStopId: 'stop-1' })
  })

  it('is the office’s alone', () => {
    open('Principal')
    expect(screen.getByText("Adding a route is the transport office's job")).toBeInTheDocument()
  })
})
