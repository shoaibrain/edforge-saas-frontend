import { describe, expect, it } from 'vitest'
import type { Persona } from '@edforge/abac'
import { PERSONAS } from '@edforge/abac'
import { RT_ACCESS, healthRoomAccess, routeAccess, rtAccess, type RtView } from '../access'

const views = Object.keys(RT_ACCESS) as RtView[]

describe('rtAccess', () => {
  it('gives every view to its act roles and read roles, and to no one else', () => {
    for (const view of views) {
      const rule = RT_ACCESS[view]
      for (const p of PERSONAS) {
        const expected = rule.act.includes(p) ? 'act' : rule.read?.includes(p) ? 'read' : 'none'
        expect(rtAccess(view, [p]), `${view} as ${p}`).toBe(expected)
      }
    }
  })

  it('never lets a parent, student, teacher, accountant or counselor into a staff care or bus page', () => {
    const outsiders: Persona[] = ['student', 'teacher', 'accountant', 'counselor', 'librarian', 'staff', 'caretaker']
    for (const view of views) for (const p of outsiders) expect(rtAccess(view, [p]), `${view} as ${p}`).toBe('none')
    const parentViews = views.filter((v) => rtAccess(v, ['parent']) !== 'none')
    expect(parentViews).toEqual(['my-childs-bus/bus', 'my-childs-bus/someone-else'])
  })

  it('lets a parent read their child\'s bus and act only through its sheets', () => {
    expect(rtAccess('my-childs-bus/bus', ['parent'])).toBe('read')
    expect(rtAccess('my-childs-bus/someone-else', ['parent'])).toBe('act')
  })

  it('does not answer the health room or a route, whose access depends on the time or the route', () => {
    expect(Object.keys(RT_ACCESS)).not.toContain('sick-bay/sick-bay')
    expect(Object.keys(RT_ACCESS)).not.toContain('route/route')
  })

  it('gives the route fee to the admin, read by leaders', () => {
    expect(rtAccess('route/fee', ['admin'])).toBe('act')
    expect(rtAccess('route/fee', ['principal'])).toBe('read')
    expect(rtAccess('route/fee', ['vice-principal'])).toBe('read')
    expect(rtAccess('route/fee', ['driver'])).toBe('none')
  })

  it('takes the most a user may do across the personas they hold', () => {
    expect(rtAccess('care/overview', ['teacher', 'warden'])).toBe('act')
    expect(rtAccess('care/out-passes', ['admin'])).toBe('read')
    expect(rtAccess('care/out-passes', ['admin', 'warden'])).toBe('act')
    expect(rtAccess('night-attendance/roll', ['principal'])).toBe('none')
  })

  it('lets leaders read rooms, buses and trips with no job', () => {
    for (const v of ['rooms/rooms-beds', 'buses/vehicles', 'buses/bus', 'trips-today/overview'] as RtView[]) {
      expect(rtAccess(v, ['principal'])).toBe('read')
      expect(rtAccess(v, ['vice-principal'])).toBe('read')
    }
    expect(rtAccess('rooms/room', ['vice-principal'])).toBe('none')
  })
})

describe('healthRoomAccess', () => {
  it('belongs to the nurse by day and the warden by night', () => {
    expect(healthRoomAccess(['nurse'], 'day')).toBe('act')
    expect(healthRoomAccess(['nurse'], 'night')).toBe('read')
    expect(healthRoomAccess(['warden'], 'night')).toBe('act')
    expect(healthRoomAccess(['warden'], 'day')).toBe('read')
    expect(healthRoomAccess(['admin'], 'day')).toBe('read')
  })

  it('stays closed to leaders and teachers, who learn of a visit elsewhere', () => {
    for (const p of ['principal', 'vice-principal', 'teacher', 'parent', 'driver'] as Persona[]) {
      expect(healthRoomAccess([p], 'day')).toBe('none')
      expect(healthRoomAccess([p], 'night')).toBe('none')
    }
  })
})

describe('routeAccess', () => {
  const route = { driverStaffId: 'robert' }

  it('lets a driver act only on the route they drive', () => {
    expect(routeAccess(['driver'], route, 'robert')).toBe('act')
    expect(routeAccess(['driver'], route, 'luis')).toBe('none')
    expect(routeAccess(['driver'], route, null)).toBe('none')
  })

  it('gives a bus aide no route until the server names their assignment (edforge #2403)', () => {
    expect(routeAccess(['helper'], route, 'walter')).toBe('none')
  })

  it('lets the admin act and leaders read any route', () => {
    expect(routeAccess(['admin'], route, 'x')).toBe('act')
    expect(routeAccess(['principal'], route, 'x')).toBe('read')
    expect(routeAccess(['teacher'], route, 'x')).toBe('none')
  })
})
