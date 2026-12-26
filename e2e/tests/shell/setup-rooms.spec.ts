// spec: Academics setup SET-B9 / SET-C2 (#990)
// seed: e2e/tests/seed.spec.ts
//
// Rooms at /academics/setup/rooms: rooms by building and floor with the class
// in each shift (@smoke), the inspector's changed-fields-only PATCH, and the
// tier-2 delete that moves every class before DELETE (the server's delete does
// not check sections — V-1). Mocked with page.route, never a live tenant.
// Written, not run (GitHub Actions is refused).

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { E2E_TENANT } from '../../fixtures/role-data.mjs'

const SCHOOL = E2E_TENANT.schoolId

const room = (locationId: string, roomNumber: string, buildingName?: string, floorNumber?: number) => ({
  locationId,
  schoolId: SCHOOL,
  tenantId: 'e2e',
  roomNumber,
  ...(buildingName && { buildingName }),
  ...(floorNumber !== undefined && { floorNumber }),
  capacity: 30,
  locationType: 'classroom',
  isActive: true,
  createdAt: '2026-04-01T00:00:00.000Z',
  updatedAt: '2026-04-01T00:00:00.000Z',
})

const ROOMS = [room('r-101', '101', 'Main', 1), room('r-102', '102', 'Main', 2), room('r-b1', 'B-1')]

const SECTIONS = [
  { sectionId: 's-1a', sectionName: 'Class 1 A', sectionNumber: 'A', courseId: 'c-1', locationId: 'r-101', isActive: true },
  { sectionId: 's-2a', sectionName: 'Class 2 A', sectionNumber: 'A', courseId: 'c-2', locationId: 'r-101', isActive: true },
  { sectionId: 's-1b', sectionName: 'Class 1 B', sectionNumber: 'B', courseId: 'c-1', isActive: true },
]

const BELLS = [
  {
    bellScheduleId: 'bell-morning',
    schoolId: SCHOOL,
    tenantId: 'e2e',
    bellScheduleName: 'Morning shift',
    dayType: 'regular',
    effectiveDate: '2026-01-01',
    isActive: true,
    isDefault: false,
    startTime: '06:00',
    endTime: '09:30',
    gradeLevels: ['1'],
    periodCount: 1,
    instructionalPeriodCount: 1,
    classPeriods: [],
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  },
  {
    bellScheduleId: 'bell-day',
    schoolId: SCHOOL,
    tenantId: 'e2e',
    bellScheduleName: 'Day shift',
    dayType: 'regular',
    effectiveDate: '2026-01-01',
    isActive: true,
    isDefault: true,
    startTime: '10:00',
    endTime: '16:00',
    gradeLevels: ['2'],
    periodCount: 1,
    instructionalPeriodCount: 1,
    classPeriods: [],
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  },
]

async function mockRooms(page: Page) {
  await page.route(`**/api/schools/${SCHOOL}`, (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: { schoolId: SCHOOL, schoolName: 'E2E School', enabledGradeLevels: ['1', '2'], gradeLevelLabels: {} } })
      : route.fallback(),
  )
  await page.route('**/api/schools/*/academic-years/current', (route) =>
    route.fulfill({ json: { yearId: 'year-2083', name: '2083', status: 'active', isCurrent: true, startDate: '2026-04-14', endDate: '2027-04-13' } }),
  )
  await page.route('**/api/schools/*/locations', (route) => route.fulfill({ json: { items: ROOMS, hasMore: false } }))
  await page.route('**/api/academics/sections?**', (route) => route.fulfill({ json: { items: SECTIONS, hasMore: false } }))
  await page.route('**/api/academics/courses**', (route) =>
    route.fulfill({ json: { items: [{ courseId: 'c-1', gradeLevels: ['1'] }, { courseId: 'c-2', gradeLevels: ['2'] }], hasMore: false } }),
  )
  await page.route('**/api/schools/*/bell-schedules', (route) => route.fulfill({ json: { items: BELLS, total: BELLS.length, hasMore: false } }))
  await page.route('**/api/schools/*/shift-profile**', (route) =>
    route.fulfill({ json: { date: new Date().toISOString().slice(0, 10), classification: 'regular', isInstructionalDay: true, dayOfWeek: 'Tuesday', reason: 'regular', bell: null, gradeBells: [] } }),
  )
}

test.describe('Rooms — principal', () => {
  test.use({ role: 'Principal' })

  test('rooms by building and floor with each shift class @smoke', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await mockRooms(page)
    await page.goto('/academics/setup/rooms?manage=true')
    await expect(page.getByRole('heading', { level: 1, name: 'Rooms' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: 'Main' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 3, name: 'Floor 1' })).toBeVisible()
    const first = page.getByRole('button', { name: 'Room 101, Classroom' })
    await expect(first.getByText('Class 1 A')).toBeVisible()
    await expect(first.getByText('Class 2 A')).toBeVisible()
    await expect(page.getByText('1 class has no room')).toBeVisible()
  })

  test('edits a room with only the field that changed', async ({ page }) => {
    await mockRooms(page)
    const writes: Array<{ method: string; path: string; body?: unknown }> = []
    await page.route('**/api/schools/*/locations/r-101', async (route) => {
      writes.push({ method: route.request().method(), path: new URL(route.request().url()).pathname, body: route.request().postDataJSON() })
      await route.fulfill({ json: { ...ROOMS[0], floorNumber: 3 } })
    })
    await page.goto('/academics/setup/rooms?manage=true')
    await page.getByRole('button', { name: 'Room 101, Classroom' }).click()
    const sheet = page.getByRole('dialog')
    await sheet.getByLabel(/^Floor/).fill('3')
    await sheet.getByRole('button', { name: 'Save room' }).click()
    await expect.poll(() => writes).toEqual([{ method: 'PATCH', path: `/api/schools/${SCHOOL}/locations/r-101`, body: { floorNumber: 3 } }])
  })

  test('moves every class to the chosen room before deleting it', async ({ page }) => {
    await mockRooms(page)
    const writes: string[] = []
    await page.route('**/api/academics/sections/*?schoolId=*', async (route) => {
      const id = new URL(route.request().url()).pathname.split('/').pop()
      writes.push(`move:${id}:${(route.request().postDataJSON() as { locationId: string }).locationId}`)
      await route.fulfill({ json: {} })
    })
    await page.route('**/api/schools/*/locations/r-101', async (route) => {
      writes.push('delete:r-101')
      await route.fulfill({ status: 204, body: '' })
    })
    await page.goto('/academics/setup/rooms?manage=true')
    await page.getByRole('button', { name: 'Delete room 101' }).click()
    const alert = page.getByRole('alertdialog')
    await expect(alert.getByText('2 classes meet here. Choose the room they move to.')).toBeVisible()
    await alert.getByRole('button', { name: 'Move and delete' }).click()
    await expect.poll(() => writes).toEqual(['move:s-1a:r-102', 'move:s-2a:r-102', 'delete:r-101'])
  })
})
