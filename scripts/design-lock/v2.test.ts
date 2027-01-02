// @vitest-environment node
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { build } from './v2.mjs'
import { asProblems, compareMap, searchProblems } from './map-check.mjs'

/** A two-place design checkout: one approved view with two states and two personas, one parked view. */
function design() {
  const dir = mkdtempSync(join(tmpdir(), 'v2-lock-'))
  const put = (rel: string, body: string) => {
    mkdirSync(dirname(join(dir, rel)), { recursive: true })
    writeFileSync(join(dir, rel), body)
  }
  put('scripts/lib.mjs', "export const AREAS = [{ id: 'shell', dir: 'modules/shell' }]\n")
  put('scripts/build-site.mjs', '')
  for (const f of ['places/nav.json', 'places/links.json', 'places/decisions.json', 'tokens/tokens.json', 'sample-school/school.json', 'kit/shell.css']) put(f, '{}')
  put('tokens/out/tokens.css', ':root{}')
  put('modules/shell/manifest.json', '[]')
  put('modules/shell/today/today.html', '<p>today</p>')
  put('modules/shell/today/old.html', '<p>old</p>')
  put('modules/shell/today/idea.html', '<p>idea</p>')
  const view = (id: string, screen: string, file: string, status: string) => ({
    id, screen, status, kind: 'view', path: `screens/shell/today/${file}`, devices: ['phone', 'desktop'],
    states: ['default', 'empty'], personas: ['admin', 'vice-principal'], personaParam: { 'vice-principal': 'vp' },
  })
  put('places/places.json', JSON.stringify({
    places: [{ id: 'today', route: '/home', lane: 'shell', status: 'approved', views: [view('today', 'shell-today-today', 'today.html', 'approved'), view('old', 'shell-today-old', 'old.html', 'parked'), view('idea', 'shell-today-idea', 'idea.html', 'proposal')] }],
    kits: [],
  }))
  return dir
}

const record = { name: 'v2.0.0', repository: 'owner/design', commit: 'a'.repeat(40) }

describe('design 2 lock and map (v2.mjs)', () => {
  it('pins the commit and hashes the files the gate reads, leaving parked views out', async () => {
    const { lock } = await build(design(), record)
    expect(lock.design).toEqual({ repo: 'owner/design', commit: 'a'.repeat(40), name: 'v2.0.0', approvedProposals: [] })
    expect(Object.keys(lock.modules.shell.files)).toEqual(['modules/shell/manifest.json', 'modules/shell/today/today.html'])
    expect(lock.modules.foundation.files).toHaveProperty(['places/places.json'])
    // The approved place's route alone, as the sha256 of its shape.
    expect(lock.routes).toEqual([createHash('sha256').update('/home').digest('hex')])
    expect(JSON.stringify(lock)).not.toContain('<p>')
  })

  it('maps one capture per state and per other persona, not built yet, on the place route', async () => {
    const { map } = await build(design(), record)
    expect(Object.keys(map.screens)).toEqual(['shell-today-today', 'shell-today-today--as-vp', 'shell-today-today--empty'])
    expect(map.screens['shell-today-today--empty']).toMatchObject({ status: 'not built yet', route: '/home', state: 'empty', persona: 'admin', school: 'review' })
    expect(map.screens['shell-today-today--as-vp'].persona).toBe('vp')
  })

  it('judges a refused page as the person it refuses, not as the first persona', async () => {
    const dir = design()
    const places = JSON.parse(readFileSync(join(dir, 'places/places.json'), 'utf8'))
    Object.assign(places.places[0].views[0], { states: ['default', 'empty', 'denied'], statePersona: { denied: 'vice-principal' } })
    writeFileSync(join(dir, 'places/places.json'), JSON.stringify(places))
    const { map } = await build(dir, record)
    expect(map.screens['shell-today-today--denied'].persona).toBe('vp')
    expect(map.screens['shell-today-today--empty'].persona).toBe('admin')
  })

  it('keeps a capture a builder mapped while its screen is unchanged, and resets it when redrawn', async () => {
    const dir = design()
    const mapped = { status: 'mapped', design: 'screens/shell/today/today.html', place: 'today/today', route: '/home', scenario: 'x' }
    const previous = { screens: { 'shell-today-today': mapped, 'shell-today-gone': mapped } }
    const { lock } = await build(dir, record)
    const kept = await build(dir, record, previous, lock)
    expect(kept.map.screens['shell-today-today']).toEqual(mapped)
    expect(kept.map.screens).not.toHaveProperty('shell-today-gone')
    writeFileSync(join(dir, 'modules/shell/today/today.html'), '<p>redrawn</p>')
    const redrawn = await build(dir, record, previous, lock)
    expect(redrawn.map.screens['shell-today-today'].status).toBe('not built yet')
  })

  it('locks a proposal only when the lock record approves it', async () => {
    const out = await build(design(), record)
    expect(out.leftOut).toEqual(['today/idea'])
    expect(Object.keys(out.map.screens).some((k) => k.startsWith('shell-today-idea'))).toBe(false)
    const ok = await build(design(), { ...record, approvedKeys: ['today/idea'] })
    expect(ok.lock.design.approvedProposals).toEqual(['today/idea'])
    expect(ok.map.screens).toHaveProperty(['shell-today-idea'])
  })

  it('leaves out a view the lock record holds back until its new drawing is approved', async () => {
    const out = await build(design(), { ...record, notApprovedInThisVersion: { keys: ['today/today'] } })
    expect(out.held).toEqual(['today/today'])
    expect(out.lock.design.notApproved).toEqual(['today/today'])
    expect(Object.keys(out.map.screens).some((k) => k.startsWith('shell-today-today'))).toBe(false)
    expect(out.lock.modules.shell).toBeUndefined()
    await expect(build(design(), { ...record, notApprovedInThisVersion: { keys: ['today/nope'] } })).rejects.toThrow(/today\/nope/)
  })

  it('gives a view drawn as another screen\'s state no capture of its own, and refuses one that names no drawn state', async () => {
    const dir = design()
    const places = JSON.parse(readFileSync(join(dir, 'places/places.json'), 'utf8'))
    const asState = (state: string) => ({ id: 'empty-day', screen: null, status: 'approved', kind: 'preset', path: 'screens/shell/today/today.html', devices: ['phone'], states: [state], personas: ['admin', 'principal'], fromState: { screen: 'shell-today-today', state } })
    places.places[0].views.push(asState('empty'))
    writeFileSync(join(dir, 'places/places.json'), JSON.stringify(places))
    const { map } = await build(dir, record)
    expect(Object.keys(map.screens).filter((k) => !/^shell-today-today(--|$)/.test(k))).toEqual([])
    places.places[0].views[3] = asState('gone')
    writeFileSync(join(dir, 'places/places.json'), JSON.stringify(places))
    await expect(build(dir, record)).rejects.toThrow(/today\/empty-day has no screen id and its state shell-today-today--gone is not drawn/)
  })

  it('map check takes a search only on a sheet, as a bare query naming none of the route\'s keys', () => {
    const sheet = { kind: 'sheet', route: '/academics/timetable' }
    expect(searchProblems('c', { ...sheet, search: 'view=cover&section=$coverSectionId' })).toEqual([])
    expect(searchProblems('c', { kind: 'view', route: '/academics/timetable', search: 'view=cover' })).toEqual(['c: search is for a sheet opened on another view\'s route; this capture\'s kind is "view"'])
    expect(searchProblems('c', { ...sheet, search: '?view=cover' })).toEqual(['c: search must be a query without its "?", e.g. "view=cover&section=$coverSectionId"'])
    expect(searchProblems('c', { kind: 'sheet', route: '/academics/classrooms/$sectionId', search: 'section=$sectionId' })).toEqual(['c: search names $sectionId, which the route already takes'])
  })

  it('map check refuses a capture keyed by no screen id', async () => {
    const { map } = await build(design(), record)
    const bad = JSON.parse(JSON.stringify(map))
    bad.screens['null--as-teacher'] = { ...map.screens['shell-today-today'] }
    bad.screens['null'] = { ...map.screens['shell-today-today'] }
    expect(compareMap(map, bad)).toEqual([
      '"null--as-teacher": not a screen id (a capture is keyed by its design screen id, e.g. academics-students-list--empty)',
      '"null": not a screen id (a capture is keyed by its design screen id, e.g. academics-students-list--empty)',
    ])
  })

  it('map check lets a screen add a query to its place route, and nothing else', async () => {
    const { map } = await build(design(), record)
    const at = (route: string) => {
      const m = structuredClone(map)
      m.screens['shell-today-today'] = { ...m.screens['shell-today-today'], route }
      return compareMap(map, m)
    }
    expect(at('/home?view=form')).toEqual([])
    expect(at('/home/form')).toHaveLength(1)
    expect(at('/other?view=form')).toHaveLength(1)
  })

  it('map check takes a golden capture only as its frame at a golden route, mapped, with its page', async () => {
    const { map } = await build(design(), record)
    const base = map.screens['shell-today-today']
    const golden = (patch: Record<string, unknown> = {}, key = 'shell-today-today@golden-time') => {
      const m = JSON.parse(JSON.stringify(map))
      m.screens[key] = { ...base, route: '/dev/golden/time', status: 'mapped', ...patch }
      return m
    }
    const pages = new Set(['apps/shell/src/pages/_golden/time/index.tsx'])
    const has = (f: string) => pages.has(f)
    expect(compareMap(map, golden(), has)).toEqual([])
    expect(compareMap(map, golden({ route: '/dev/door/time' }), has)).toEqual([])
    expect(compareMap(map, golden({ route: '/dev/golden/table' }), has)).toEqual(['shell-today-today@golden-time: route is "/dev/golden/table"; a golden capture is drawn at /dev/golden/time or /dev/door/time'])
    expect(compareMap(map, golden({ route: '/home' }), has)[0]).toContain('route is "/home"')
    expect(compareMap(map, golden({ persona: 'teacher' }), has)).toEqual(['shell-today-today@golden-time: persona is "teacher", shell-today-today gives "admin"'])
    expect(compareMap(map, golden({ devices: ['phone'] }), has)[0]).toContain('devices is ["phone"]')
    expect(compareMap(map, golden({ status: 'not built yet' }), has)[0]).toContain('status is "not built yet"')
    expect(compareMap(map, golden(), () => false)).toEqual(['shell-today-today@golden-time: apps/shell/src/pages/_golden/time/index.tsx does not exist'])
    expect(compareMap(map, golden({}, 'made-up@golden-time'), has)).toEqual(['made-up@golden-time: made-up is not a capture of the locked design, so no golden page can stand for it'])
    expect(compareMap(map, golden({}, 'null@golden-time'), has)[0]).toContain('null is not a capture')
    expect(compareMap(map, golden({}, 'shell-today-today@golden-Time'), has)[0]).toContain('not a screen id')
  })

  it('a pin move keeps a golden capture while its frame is unchanged, with its frame\'s fields', async () => {
    const dir = design()
    const first = await build(dir, record)
    const previous = JSON.parse(JSON.stringify(first.map))
    previous.screens['shell-today-today@golden-time'] = { ...previous.screens['shell-today-today'], route: '/dev/golden/time', status: 'mapped', note: 'golden' }
    const again = await build(dir, record, previous, first.lock)
    expect(again.map.screens['shell-today-today@golden-time']).toMatchObject({ route: '/dev/golden/time', status: 'mapped', note: 'golden', design: first.map.screens['shell-today-today'].design })
    const gone = JSON.parse(JSON.stringify(previous))
    gone.screens['made-up@golden-time'] = gone.screens['shell-today-today@golden-time']
    expect((await build(dir, record, gone, first.lock)).map.screens['made-up@golden-time']).toBeUndefined()
  })

  it('map check fails a capture removed, added or moved, and lets a builder map one', async () => {
    const { map } = await build(design(), record)
    const copy = () => JSON.parse(JSON.stringify(map))
    expect(compareMap(map, copy())).toEqual([])
    const mapped = copy()
    Object.assign(mapped.screens['shell-today-today'], { status: 'mapped', scenario: 'x', gaps: [], expect: 'Today' })
    expect(compareMap(map, mapped)).toEqual([])
    const removed = copy()
    delete removed.screens['shell-today-today']
    expect(compareMap(map, removed)).toEqual(['shell-today-today: missing (the locked design has it)'])
    const moved = copy()
    moved.screens['shell-today-today'].route = '/dev/x'
    expect(compareMap(map, moved)[0]).toContain('route is "/dev/x"')
    const added = copy()
    added.screens['made-up'] = { ...map.screens['shell-today-today'] }
    expect(compareMap(map, added)).toEqual(['made-up: not a capture of the locked design'])
  })
})

describe('"as" judges a state as other personas, each with its own status', () => {
  const personas = { admin: 'TenantAdmin', principal: 'Principal' }
  it('takes personas of map.json on a state that is not default', () => {
    expect(asProblems('x--offline', { persona: 'admin', state: 'offline', as: { principal: 'mapped' } }, personas)).toEqual([])
    expect(asProblems('x--offline', { persona: 'admin', state: 'offline' }, personas)).toEqual([])
  })
  it('refuses a list, a default state, an unknown or own persona and an unknown status', () => {
    expect(asProblems('x--offline', { persona: 'admin', state: 'offline', as: ['principal'] }, personas)).toEqual(['x--offline: as must map each persona to its status'])
    expect(asProblems('x', { persona: 'admin', state: 'default', as: { principal: 'mapped' } }, personas)).toEqual([expect.stringMatching(/as is for a state/)])
    expect(asProblems('x--offline', { persona: 'admin', state: 'offline', as: { nobody: 'mapped', admin: 'done' } }, personas)).toEqual([
      'x--offline: as names nobody, which is not a persona in map.json',
      'x--offline: as names admin, the capture\'s own persona',
      'x--offline: as gives admin the status "done"',
    ])
  })
})
