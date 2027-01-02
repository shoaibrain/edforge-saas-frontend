/**
 * People Router Configuration
 * 
 * Defines the internal routing for the People micro-frontend.
 * The Shell's AppShell handles all layout concerns (Header, Sidebar).
 */

import {
    createRoute,
    lazyRouteComponent,
    createRootRoute,
    Outlet,
} from '@tanstack/react-router'
import { createRemoteRouter } from '@edforge/config/remote-router'
import { LOADING_DELAY_MS, LoadingState, MfeNotFoundBoundary, RouteError } from '@edforge/ui'
import { PeopleLayout } from './layouts/PeopleLayout'
import { Overview } from './routes/overview'
import { validateAttendanceSearch, validateLeaveSearch, validateProfileSearch, validateStaffEditSearch, validateStaffSearch } from './lib/people'

// One chunk per area (named below), not one for the whole module: a phone on a slow
// link fetches the area it opens. Finer than this, the extra chunks cost more than they save.
const StaffPage = lazyRouteComponent(() => import(/* webpackChunkName: "people-staff" */ './routes/staff'))
const StaffPersonPage = lazyRouteComponent(() => import(/* webpackChunkName: "people-staff" */ './routes/staff/person'))
const StaffNewPage = lazyRouteComponent(() => import(/* webpackChunkName: "people-staff" */ './routes/staff/new'))
const StaffEditPage = lazyRouteComponent(() => import(/* webpackChunkName: "people-staff" */ './routes/staff/edit'))
const AttendancePage = lazyRouteComponent(() => import(/* webpackChunkName: "people-time" */ './routes/attendance'))
const LeavePage = lazyRouteComponent(() => import(/* webpackChunkName: "people-time" */ './routes/leave'))
const ResidencePage = lazyRouteComponent(() => import(/* webpackChunkName: "people-care" */ './routes/residence'))
const HealthRoomPage = lazyRouteComponent(() => import(/* webpackChunkName: "people-care" */ './routes/residence/health-room'))
const RoomsPage = lazyRouteComponent(() => import(/* webpackChunkName: "people-care" */ './routes/residence/rooms'))
const NightPage = lazyRouteComponent(() => import(/* webpackChunkName: "people-care" */ './routes/residence/night'))
const DrivePage = lazyRouteComponent(() => import(/* webpackChunkName: "people-transport" */ './routes/transport/drive'))
const TripsPage = lazyRouteComponent(() => import(/* webpackChunkName: "people-transport" */ './routes/transport/office'))
const AddRoutePage = lazyRouteComponent(() => import(/* webpackChunkName: "people-transport" */ './routes/transport/add-route'))
const RoutePage = lazyRouteComponent(() => import(/* webpackChunkName: "people-transport" */ './routes/transport/route'))
const BusesPage = lazyRouteComponent(() => import(/* webpackChunkName: "people-transport" */ './routes/transport/buses'))
const HelperTripPage = lazyRouteComponent(() => import(/* webpackChunkName: "people-transport" */ './routes/transport/trip'))
const DocumentsPage = lazyRouteComponent(() => import(/* webpackChunkName: "people-documents" */ './routes/documents'))

// ============================================================================
// ROOT ROUTE
// ============================================================================

const rootRoute = createRootRoute({
    component: () => (
        <PeopleLayout>
            <Outlet />
        </PeopleLayout>
    ),
})

// Overview (Index)
const indexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: Overview,
})

// Staff
const staffRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/staff',
    component: StaffPage,
    validateSearch: validateStaffSearch,
})

// Add staff
const staffNewRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/staff/new',
    component: StaffNewPage,
})

// One person: the design 2 profile in the v2 frame, the tabbed page before it (routes/staff/person.tsx).
const staffDetailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/staff/$staffId',
    component: StaffPersonPage,
    validateSearch: validateProfileSearch,
})

// Edit staff: the Add staff form in edit mode
const staffEditRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/staff/$staffId/edit',
    component: StaffEditPage,
    validateSearch: validateStaffEditSearch,
})

// Night attendance
const nightRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/residence/night-attendance',
    component: NightPage,
    validateSearch: (search: Record<string, unknown>): { residence?: string; night?: string } => ({
        ...(typeof search.residence === 'string' && { residence: search.residence }),
        ...(typeof search.night === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(search.night) && { night: search.night }),
    }),
})

// Residence: its views are chosen in the address
const residenceRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/residence',
    component: ResidencePage,
})

// Rooms and beds
const roomsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/residence/rooms',
    component: RoomsPage,
})

// Health room
const healthRoomRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/residence/sick-bay',
    component: HealthRoomPage,
})

// Leave board
const leaveRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/leave',
    component: LeavePage,
    validateSearch: validateLeaveSearch,
})

// Staff attendance (only while the school has it on)
const attendanceRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/attendance',
    component: AttendancePage,
    validateSearch: validateAttendanceSearch,
})

// Drive mode: the driver's trip
const driveRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/transport/drive',
    component: DrivePage,
})

// Today's trip: the bus helper's page
const helperRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/transport/trip',
    component: HelperTripPage,
})

// Trips today: the transport office's view
const tripsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/transport',
    component: TripsPage,
})

// Add a route
const addRouteRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/transport/routes/new',
    component: AddRoutePage,
})

// One route: its stops and riders
const routeDetailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/transport/routes/$routeId',
    component: RoutePage,
})

// Buses, and one bus as `?bus=`
const busesRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/transport/buses',
    component: BusesPage,
    validateSearch: (search: Record<string, unknown>): { bus?: string } => (typeof search.bus === 'string' ? { bus: search.bus } : {}),
})

// School papers
const documentsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/documents',
    component: DocumentsPage,
})

const routeTree = rootRoute.addChildren([
    indexRoute,
    staffRoute,
    staffNewRoute,
    staffDetailRoute,
    staffEditRoute,
    nightRoute,
    residenceRoute,
    roomsRoute,
    healthRoomRoute,
    leaveRoute,
    attendanceRoute,
    driveRoute,
    helperRoute,
    tripsRoute,
    busesRoute,
    routeDetailRoute,
    addRouteRoute,
    documentsRoute,
])

export const router = createRemoteRouter({
    routeTree,
    basepath: '/people',
    defaultNotFoundComponent: () => <MfeNotFoundBoundary mfe="people" />, // M0.5 — was () => null which hid cross-MFE nav bugs
    defaultErrorComponent: RouteError,
    defaultPendingMs: LOADING_DELAY_MS,
    defaultPendingComponent: () => <LoadingState delayMs={0} className="px-4 py-6 sm:px-6" />,
})

declare module '@tanstack/react-router' {
    interface Register {
        router: typeof router
    }
}
