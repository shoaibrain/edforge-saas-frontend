/**
 * Messages mock layer (gap 1): the school's notes inbox, read marks, a
 * child's bus today, and the tenant switches that show the feature. Layer it
 * on top of mockShellApi (routes registered later win). Notes are written
 * the way the server writes them (bus alerts link to the child's bus;
 * conversation notes to the conversation), dated around the school's day.
 */
import type { Page, Route } from '@playwright/test'
import { E2E_TENANT } from './role-data.mjs'
import { SCHOOL_TIME_ZONE } from './school-day'

export const AARAV = '6f1c2a40-8d1e-4b7a-9c3e-1a2b3c4d5e01'
export const ANVI = '6f1c2a40-8d1e-4b7a-9c3e-1a2b3c4d5e02'
const CONVERSATION = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d'

function json(body: unknown, status = 200) {
  return { status, contentType: 'application/json', body: JSON.stringify(body) }
}

/** An instant `minutes` after the school's midnight, `daysAgo` days back. */
export function schoolTime(daysAgo: number, hh: number, mm: number): string {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: SCHOOL_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    new Date(Date.now() - daysAgo * 86_400_000),
  )
  // Kathmandu is UTC+5:45 all year.
  const utc = Date.parse(`${day}T00:00:00Z`) + (hh * 60 + mm - 345) * 60_000
  return new Date(utc).toISOString()
}

let n = 0
const sendId = () => (++n).toString(16).padStart(32, 'a')

export interface Note {
  sendId: string
  category: 'attendance' | 'transport' | 'reminder' | 'notice' | 'billing' | 'general'
  title: string
  body: string
  link?: string
  deliveredAt: string
  readAt?: string
}

function note(
  daysAgo: number,
  hh: number,
  mm: number,
  category: Note['category'],
  title: string,
  body: string,
  opts: { link?: string; read?: boolean } = {},
): Note {
  const deliveredAt = schoolTime(daysAgo, hh, mm)
  return { sendId: sendId(), category, title, body, ...(opts.link ? { link: opts.link } : {}), deliveredAt, ...(opts.read ? { readAt: deliveredAt } : {}) }
}

const bus = (id: string) => `/transport/students/${id}/bus`

export function parentNotes(): Note[] {
  n = 0
  return [
    note(0, 9, 40, 'notice', 'Second term exams begin Friday', 'Grade 7 starts with Science at 10:00 AM in Room 7. Bring the admit card.', {
      link: '/notices/4c1d',
    }),
    note(0, 7, 44, 'transport', 'Off the bus', 'Aarav got off Bus 2 at 7:44 AM.', { link: bus(AARAV), read: true }),
    note(0, 7, 12, 'transport', 'On the bus', 'Aarav got on Bus 2 at 7:12 AM.', { link: bus(AARAV) }),
    note(0, 7, 4, 'transport', 'Bus near your stop', 'Bus 2 is close to Gajuri bazaar.', { read: true }),
    note(1, 16, 22, 'transport', 'Off the bus', 'Aarav got off Bus 2 at 4:22 PM.', { link: bus(AARAV), read: true }),
    note(1, 15, 58, 'transport', 'Off the bus', 'Anvi got off Bus 1 at 3:58 PM.', { link: bus(ANVI), read: true }),
    note(1, 13, 15, 'notice', 'School closed on 10 Poush', 'Christmas Day. Buses don’t run that day.', { link: '/notices/7e2a', read: true }),
    note(2, 15, 40, 'general', 'Photo day moved to 8 Poush', 'Class photos at 9:00 AM. Wear the full uniform.', { read: true }),
    note(2, 7, 10, 'transport', 'On the bus', 'Aarav got on Bus 2 at 7:10 AM.', { link: bus(AARAV), read: true }),
  ]
}

export function staffNotes(): Note[] {
  n = 100
  return [
    note(0, 10, 10, 'reminder', 'Marks to enter: Unit test 2', '24 marks are still to enter for 10 B in Unit test 2.'),
    note(0, 9, 5, 'general', 'Kamala Shrestha', 'New message', { link: `/messages/${CONVERSATION}` }),
    note(1, 13, 15, 'notice', 'School closed on 10 Poush', 'Christmas Day. No classes, no buses.', { read: true }),
  ]
}

export const studentBus = (studentId: string) => ({
  studentId,
  routeId: 'route-2',
  routeName: 'Bus 2',
  pickupStopId: 'gajuri-bazaar',
  dropStopId: 'gajuri-bazaar',
  stops: [
    { stopId: 'bus-park', name: 'Gajuri bus park', pickupTime: '06:45', dropTime: '16:40' },
    { stopId: 'mahadevbesi', name: 'Mahadevbesi', pickupTime: '07:03', dropTime: '16:30' },
    { stopId: 'gajuri-bazaar', name: 'Gajuri bazaar', pickupTime: '07:12', dropTime: '16:22' },
    { stopId: 'thopal', name: 'Thopal', pickupTime: '07:21', dropTime: '16:10' },
    { stopId: 'school', name: 'School', pickupTime: '07:44', dropTime: '15:50' },
  ],
  trip: { routeId: 'route-2', tripId: 'trip-1', direction: 'to_school', startedAt: schoolTime(0, 6, 40), stale: false },
  ride: { boardedAt: schoolTime(0, 7, 12), droppedAt: schoolTime(0, 7, 44) },
})

export const CHILDREN = [
  { studentId: AARAV, firstName: 'Aarav', lastName: 'Sharma', email: '', gradeLevel: 'Grade 7', schoolId: E2E_TENANT.schoolId },
  { studentId: ANVI, firstName: 'Anvi', lastName: 'Sharma', email: '', gradeLevel: 'Grade 3', schoolId: E2E_TENANT.schoolId },
]

export interface MessagesMock {
  /** Notes the inbox serves; empty for the empty state. */
  notes?: Note[]
  /** `acad*` switches on; the default turns on the messaging ones. */
  switches?: Record<string, boolean>
  /** Answer the inbox with this status instead (404 = switched off, 500 = failed). */
  inboxStatus?: number
  /** What the preferences route starts with. */
  prefs?: Prefs
}

export interface Prefs {
  push: boolean
  quietHours: { start: string; end: string } | null
  mutedCategories: string[]
}

export interface MessagesCapture {
  reads: Array<{ sendId: string; deliveredAt: string }>
  prefs: Prefs[]
}

export async function mockMessages(page: Page, opts: MessagesMock = {}): Promise<MessagesCapture> {
  const notes = opts.notes ?? parentNotes()
  const switches = opts.switches ?? { acadSystemMessages: true, acadMessagePrefs: true, acadTransport: true, acadBusTracking: true, acadConversations: true }
  const captured: MessagesCapture = { reads: [], prefs: [] }
  let prefs = opts.prefs ?? { push: true, quietHours: { start: '21:00', end: '06:00' }, mutedCategories: [] }

  await page.route('**/api/tenants/my/settings**', async (route: Route) => {
    if (!route.request().url().includes('include=switches')) return route.fallback()
    await route.fulfill(json({ featureSwitches: switches }))
  })
  await page.route('**/api/academics/students?**', async (route: Route) => {
    if (route.request().headers()['x-role-context'] !== 'Parent') return route.fallback()
    await route.fulfill(json({ items: CHILDREN }))
  })
  await page.route('**/api/messages/system/inbox**', async (route: Route) => {
    if (opts.inboxStatus)
      return route.fulfill(json({ code: opts.inboxStatus === 404 ? 'SYSTEM_MESSAGES_DISABLED' : 'INTERNAL', message: 'x' }, opts.inboxStatus))
    await route.fulfill(json({ items: notes }))
  })
  await page.route('**/api/messages/preferences**', async (route: Route) => {
    if (route.request().method() === 'PUT') {
      const { schoolId: _schoolId, ...next } = route.request().postDataJSON()
      prefs = next
      captured.prefs.push(next)
    }
    await route.fulfill(json(prefs))
  })
  await page.route('**/api/messages/system/read', async (route: Route) => {
    captured.reads.push(route.request().postDataJSON())
    await route.fulfill(json({ ok: true }))
  })
  await page.route('**/api/academics/transport/students/*/bus**', async (route: Route) => {
    const id = /students\/([^/]+)\/bus/.exec(route.request().url())?.[1] ?? AARAV
    await route.fulfill(json(studentBus(id)))
  })
  return captured
}
