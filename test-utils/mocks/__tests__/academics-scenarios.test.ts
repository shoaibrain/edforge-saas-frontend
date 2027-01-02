import { describe, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../server'
import manifest from '../../fixtures/manifest.academics.json'
import { academicsScenario, pending, scenarioNames, useAcademicsScenario } from '../academics-scenarios'

const get = (path: string) => fetch(new URL(path, window.location.href))
const SID = '00000001-0000-4000-8000-000000000001'

describe('academics scenarios', () => {
  it('covers every state of every Academics screen in the manifest, by scenario or pending entry', () => {
    const known = new Set([...scenarioNames, ...pending.map((p) => p.name)])
    const wanted = (manifest as Array<{ id: string; states: string[] }>).flatMap((m) => m.states.map((s) => `${m.id}:${s}`))
    expect(wanted.filter((n) => !known.has(n))).toEqual([])
    expect([...known].filter((n) => !wanted.includes(n))).toEqual([])
    expect(new Set(scenarioNames).size).toBe(scenarioNames.length)
    expect(pending.every((p) => p.reason.length > 10)).toBe(true)
  })

  it('builds handlers for every registered name, and refuses a pending one', () => {
    for (const n of scenarioNames) expect(academicsScenario(n).length).toBeGreaterThan(0)
    expect(() => academicsScenario(pending[0].name)).toThrow(/pending/)
  })

  it('serves the usual, empty and big student lists', async () => {
    useAcademicsScenario(server, 'academics-students-list:default')
    const usual = await (await get(`/api/academics/students?schoolId=${SID}&total=true&limit=500`)).json()
    expect(usual.total).toBe(438)
    useAcademicsScenario(server, 'academics-students-list:big')
    expect((await (await get(`/api/academics/students?schoolId=${SID}&total=true&limit=10`)).json()).total).toBe(2412)
    useAcademicsScenario(server, 'academics-students-list:empty')
    expect((await (await get(`/api/academics/students?schoolId=${SID}&total=true`)).json()).items).toEqual([])
  })

  it('answers error, no-access and offline in the API shapes, and loading never', async () => {
    useAcademicsScenario(server, 'academics-classes-list:error')
    const err = await get(`/api/academics/sections?schoolId=${SID}`)
    expect(err.status).toBe(500)
    expect(await err.json()).toMatchObject({ statusCode: 500, code: 'INTERNAL_ERROR' })
    useAcademicsScenario(server, 'academics-classes-list:no-access')
    expect((await get(`/api/academics/sections?schoolId=${SID}`)).status).toBe(403)
    useAcademicsScenario(server, 'academics-classes-list:offline')
    await expect(get(`/api/academics/sections?schoolId=${SID}`)).rejects.toThrow()
    useAcademicsScenario(server, 'academics-classes-list:loading')
    const raced = await Promise.race([get(`/api/academics/sections?schoolId=${SID}`).then(() => 'answered'), new Promise((r) => setTimeout(() => r('waiting'), 150))])
    expect(raced).toBe('waiting')
    expect((await get(`/api/schools/${SID}/academic-years/current`)).status).toBe(200)
  })

  it('serves the exam routine for the Second terminal exam', async () => {
    useAcademicsScenario(server, 'academics-exams-exam:default')
    const exams = await (await get(`/api/academics/exams?schoolId=${SID}`)).json()
    const second = exams.items.find((e: { examName: string }) => e.examName === 'Second terminal exam')
    const papers = await (await get(`/api/academics/exams/${second.examId}/courses?schoolId=${SID}`)).json()
    expect(papers.items).toHaveLength(31)
  })
})

describe('a refused parent', () => {
  it.each(['academics-students-list', 'academics-exams-list'] as const)('still reads their own children on %s', async (screen) => {
    server.use(http.get('/api/academics/students', () => HttpResponse.json({ items: [] })))
    useAcademicsScenario(server, `${screen}:no-access`)
    const asParent = await fetch(new URL(`/api/academics/students?schoolId=${SID}`, window.location.href), { headers: { 'X-Role-Context': 'Parent' } })
    expect(asParent.status).toBe(200)
    expect((await get(`/api/academics/students?schoolId=${SID}`)).status).toBe(403)
  })
})
