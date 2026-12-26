/**
 * Drive mode (driver-trip, design 2.0.1) with the approved difference until
 * stop events and trip events reach the server: before the trip the sign says
 * when to leave and Start trip asks for the location agreement once; while it
 * runs the sign says when it started, the stops show timetable times with none
 * passed, there is no Delay, and Help calls the school. Only the route's
 * driver gets the page.
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setDesktop, setPhone } from '../../../../../../test-utils/phone'
import { AsPersona } from '../../../__tests__/as-persona'
import type { AssignedRoute } from '../../../lib/care-transport/drive-model'

const SCHOOL = 'school-hill'
const api = vi.hoisted(() => ({ apiGet: vi.fn() }))
const drive = vi.hoisted(() => ({ value: {} as Record<string, unknown> }))
vi.mock('@edforge/api-client', async (orig) => ({ ...(await orig<Record<string, unknown>>()), apiGet: api.apiGet }))
const crew = vi.hoisted(() => ({ value: { state: 'ready', data: { items: [] as object[] } } }))
vi.mock('@edforge/api-client/hooks', () => ({ useMyTrips: () => crew.value }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
vi.mock('../../../lib/care-transport/useDrive', () => ({ useDrive: () => drive.value }))

vi.mock('@tanstack/react-router', async (orig) => ({ ...(await orig<Record<string, unknown>>()) }))
vi.mock('../../../components/care-transport/GoHome', () => ({ GoHome: () => <p>went to /home</p> }))
const gate = vi.hoisted(() => ({ on: true, status: 'ready', planChanges: false }))
vi.mock('@edforge/abac', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAcadFlag: () => gate.on }))
vi.mock('@edforge/api-client/features', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useFeatureSwitches: () => ({ status: gate.status, isOn: () => gate.planChanges }) }))

import DrivePage from '../drive'

const ROUTE: AssignedRoute = {
  routeId: 'r1',
  name: 'Mill Creek',
  stops: 3,
  riders: 29,
  leaves: '07:45',
  vehicle: { label: 'Bus 2', registrationNumber: 'SBX 4417' },
  stopList: [
    { stopId: 's1', name: 'Mill Creek bus stop', pickupTime: '07:45' },
    { stopId: 's2', name: 'Maple Avenue', pickupTime: '08:03' },
    { stopId: 's3', name: 'School', pickupTime: '08:44' },
  ],
}

function state(over: Record<string, unknown> = {}) {
  return {
    off: false, refused: false, loading: false, failed: false, route: ROUTE, granted: true, run: null, stale: false, sharing: true, keepSharing: vi.fn(), check: null, confirmEmpty: vi.fn(), dismissCheck: vi.fn(),
    endedAt: null, place: 'unknown', notice: null, moving: true, busy: false,
    agree: vi.fn(async () => undefined), start: vi.fn(async () => undefined), finish: vi.fn(async () => undefined), retry: vi.fn(),
    ...over,
  }
}

beforeEach(() => {
  gate.on = true
  gate.status = 'ready'
  gate.planChanges = false
  crew.value = { state: 'ready', data: { items: [] } }
})

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <AsPersona persona="Staff" schoolId={SCHOOL}>
        <DrivePage />
      </AsPersona>
    </QueryClientProvider>,
  )
}

const RUN = { tripId: 't1', routeId: 'r1', direction: 'to_school', startedAt: '2027-02-10T07:45:00' }

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2027-02-10T07:30:00'))
  setDesktop()
  api.apiGet.mockResolvedValue({ institutionTelephones: [{ telephoneNumber: '(555) 010-2000', institutionTelephoneNumberTypeDescriptor: 'Main' }] })
})
afterEach(() => {
  resetViewport()
  vi.useRealTimers()
})

describe('Drive mode', () => {
  it('before the trip: when to leave, the crew line and the plate, Start trip and the stops with their timetable times', async () => {
    drive.value = state()
    renderPage()
    expect(screen.getByText(/^Leave 7:45/)).toBeInTheDocument()
    expect(screen.getByText('You drive')).toBeInTheDocument()
    expect(screen.getByText('SBX 4417')).toBeInTheDocument()
    expect(screen.getByText('Mill Creek bus stop · 3 stops · 29 children')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Start trip' })).toBeInTheDocument()
    expect(screen.getByText('Your location is sent only during the trip.')).toBeInTheDocument()
    expect(screen.getAllByText('Maple Avenue').length).toBeGreaterThan(0)
  })

  it('a refused start for a missing bus helper says why and not to leave', () => {
    drive.value = state({ notice: 'aide-needed' })
    renderPage()
    expect(screen.getByText(/needs a bus helper on this bus, and none is assigned\. Don’t leave\./)).toBeInTheDocument()
  })

  it('where the school requires a helper, Start waits for the driver to say one is on board', async () => {
    drive.value = state()
    crew.value = { state: 'ready', data: { items: [{ routeId: 'r1', rules: { busAideRequired: true }, aideFirstName: 'Walter' }] } }
    renderPage()
    expect(screen.getByRole('button', { name: 'Start trip' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Walter is on board' }))
    expect(screen.getByRole('button', { name: 'Start trip' })).toBeEnabled()
  })

  it('with the helper required and none assigned, the bus cannot start and the desk is one tap away', async () => {
    drive.value = state()
    crew.value = { state: 'ready', data: { items: [{ routeId: 'r1', rules: { busAideRequired: true }, aideMissing: true }] } }
    renderPage()
    expect(screen.getByText('No helper yet')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Start trip' })).toBeDisabled()
    expect(await screen.findByRole('link', { name: 'Call the transport desk' })).toHaveAttribute('href', 'tel:5550102000')
  })

  it('a trips read that answers without a list does not break the page', () => {
    drive.value = state()
    crew.value = { state: 'ready', data: {} as { items: object[] } }
    renderPage()
    expect(screen.getByRole('button', { name: 'Start trip' })).toBeEnabled()
  })

  it('Start trip asks for the location agreement the first time, then starts', async () => {
    const s = state({ granted: false })
    drive.value = s
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: 'Start trip' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText('Share your location during trips')).toBeInTheDocument()
    expect(s.start).not.toHaveBeenCalled()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Share during trips' }))
    expect(s.agree).toHaveBeenCalled()
    await vi.waitFor(() => expect(s.start).toHaveBeenCalled())
  })

  it('once agreed, Start trip starts straight away', async () => {
    const s = state()
    drive.value = s
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: 'Start trip' }))
    expect(s.start).toHaveBeenCalled()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('while moving: the start time, no guessed next stop, no Delay, no End trip, and Help calls the school’s main number', async () => {
    drive.value = state({ run: RUN })
    renderPage()
    expect(screen.getByText("Started")).toBeInTheDocument()
    expect(screen.getByText("7:45 AM")).toBeInTheDocument()
    expect(screen.queryByText(/about|min/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delay' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'End trip' })).not.toBeInTheDocument()
    const help = await screen.findByRole('link', { name: 'Help' })
    expect(help).toHaveAttribute('href', 'tel:5550102000')
    expect(screen.getByText('Times are the route’s timetable.')).toBeInTheDocument()
    expect(screen.getByText('This morning')).toBeInTheDocument()
    expect(screen.getByText('7:45', { exact: true })).toBeInTheDocument()
  })

  it('stopped: End trip appears beside Help and ends the trip', async () => {
    const s = state({ run: RUN, moving: false })
    drive.value = s
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: 'End trip' }))
    expect(s.finish).toHaveBeenCalled()
  })

  it('says so when the school has no recent position, and when the phone lost signal', () => {
    drive.value = state({ run: RUN, stale: true })
    const { unmount } = renderPage()
    expect(screen.getByText('The school hasn’t had the bus’s location for a few minutes.')).toBeInTheDocument()
    unmount()
    drive.value = state({ run: RUN, notice: 'offline' })
    renderPage()
    expect(screen.getByText('Your phone lost signal. The location sends again when it’s back.')).toBeInTheDocument()
  })

  it('location turned off on the phone is said plainly', () => {
    drive.value = state({ run: RUN, place: 'denied' })
    renderPage()
    expect(screen.getByText(/Location is off for this site/)).toBeInTheDocument()
  })

  it('done: Trip done and location off', () => {
    drive.value = state({ endedAt: '2027-02-10T08:56:00' })
    renderPage()
    expect(screen.getByText('Trip done')).toBeInTheDocument()
    expect(screen.getByText('Location is off until the next trip starts.')).toBeInTheDocument()
  })

  it('a staff member who drives no route gets no page, and nor does a school with transport off', () => {
    drive.value = state({ route: null })
    const { unmount } = renderPage()
    expect(screen.getByText('Drive mode is for the bus driver')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Start trip' })).not.toBeInTheDocument()
    unmount()
    drive.value = state({ off: true })
    renderPage()
    expect(screen.getByText('Drive mode is for the bus driver')).toBeInTheDocument()
  })

  it('loading shows the skeleton; a failed read offers Try again', async () => {
    drive.value = state({ loading: true, route: null })
    const { container, unmount } = renderPage()
    expect(container.querySelector('[aria-busy="true"]')).toBeTruthy()
    unmount()
    const s = state({ failed: true, route: null })
    drive.value = s
    renderPage()
    expect(screen.getByText('Your route didn’t load')).toBeInTheDocument()
  })

  it('on a phone the trip hides nothing a moving driver needs: Help stays', async () => {
    setPhone()
    drive.value = state({ run: RUN })
    renderPage()
    expect(await screen.findByRole('link', { name: 'Help' })).toBeInTheDocument()
  })
})

describe('the page switch', () => {
  it('goes home while switched off', () => {
    gate.on = false
    renderPage()
    expect(screen.getByText('went to /home')).toBeInTheDocument()
  })

  it('waits for the school’s switches before deciding', () => {
    gate.on = false
    gate.status = 'loading'
    renderPage()
    expect(screen.queryByText('went to /home')).not.toBeInTheDocument()
  })
})

describe('a trip this phone did not start', () => {
  it('shares nothing until the driver taps Keep sharing, with End trip beside it', async () => {
    const value = state({ run: RUN, sharing: false })
    drive.value = value
    renderPage()
    expect(screen.getByText('Trip still running. Keep sharing?')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /end trip/i })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /keep sharing/i }))
    expect(value.keepSharing).toHaveBeenCalled()
  })
})

describe('the agreement', () => {
  it('says so when it did not save, and starts nothing', async () => {
    const value = state({ granted: false, agree: vi.fn(async () => Promise.reject(new Error('down'))) })
    drive.value = value
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: /start trip/i }))
    await userEvent.click(screen.getByRole('button', { name: /share during trips/i }))
    expect(await screen.findByText('Your agreement didn’t save. Try again.')).toBeInTheDocument()
    expect(value.start).not.toHaveBeenCalled()
  })
})

describe('the empty-bus check', () => {
  it('asks for the walk to the back and ends only on the driver’s word', async () => {
    const value = state({ run: RUN, moving: false, check: 'needed' })
    drive.value = value
    renderPage()
    expect(screen.getByText('Check the bus is empty')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'No one is on board' }))
    expect(value.confirmEmpty).toHaveBeenCalled()
  })

  it('says so when children are still marked on', () => {
    drive.value = state({ run: RUN, moving: false, check: 'on-board' })
    renderPage()
    expect(screen.getByText(/still marked on the bus/)).toBeInTheDocument()
  })
})

describe('Drive mode, children not riding', () => {
  const family = { name: 'Sam Carter' }
  const today = () => new Date().toISOString().slice(0, 10)
  const riders = (date: string, direction: string) => ({
    state: 'ready',
    data: { items: [{ routeId: 'r1', riders: [
      { studentId: 'a', name: 'Ethan Carter', pickupStopId: 's2', dropStopId: 's2', notRiding: [{ date, direction, by: family }] },
      { studentId: 'b', name: 'Anna Carter', pickupStopId: 's2', dropStopId: 's2' },
    ] }] },
  })
  const run = (direction: string) => ({ ...RUN, direction, startedAt: `${today()}T07:45:00` })

  it('says who not to wait for at their stop, before the trip and while it runs', () => {
    for (const trip of [null, run('to_school')]) {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2027-02-10T07:30:00Z'))
      crew.value = riders('2027-02-10', 'to_school')
      drive.value = state({ run: trip })
      const view = renderPage()
      expect(screen.getByText('Ethan Carter isn’t riding. Don’t wait at Maple Avenue.')).toBeInTheDocument()
      expect(screen.queryByText(/Anna Carter/)).not.toBeInTheDocument()
      view.unmount()
      vi.useRealTimers()
    }
  })

  it('leaves out a notice for the other trip or another day', () => {
    crew.value = riders('2020-01-01', 'to_school')
    drive.value = state({ run: run('to_school') })
    renderPage()
    expect(screen.queryByText(/isn’t riding/)).not.toBeInTheDocument()
  })

  it('says when the list could not be read', () => {
    gate.planChanges = true
    crew.value = { state: 'failed', data: undefined as never }
    drive.value = state()
    renderPage()
    expect(screen.getByText(/couldn’t be checked/)).toBeInTheDocument()
  })
})
