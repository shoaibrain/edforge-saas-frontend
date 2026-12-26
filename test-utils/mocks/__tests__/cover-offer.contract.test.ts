/**
 * The sample school's cover answers against the backend's schema: edforge PR 2461 at
 * 3f0e2226480a20c5417048dc94aaca177bf97949, packages/shared-types/src/schemas/academics/cover-offer.schema.ts,
 * copied here (with `dateSchema`/`timeSchema` inlined) until @aibrains/shared-types publishes it. The
 * fields the frontend asked for on #2392 are optional extensions; `.strict()` on the copy would refuse
 * them, so each answer is held to the PR's shape with the asked fields taken off first.
 */
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { SAMPLE } from '../../fixtures/sample-school'
import { server } from '../server'
import { coverFree, coverHandlers, coverPeriod, drawnOffer } from '../sample-school-cover'

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const timeSchema = z.string().regex(/^\d{2}:\d{2}$/)
const coverSignInSourceSchema = z.enum(['read', 'not_kept', 'not_marked', 'unavailable'])
const coverFreeStaffSchema = z.object({
  staffId: z.string(),
  name: z.string().nullable(),
  attendance: z.enum(['present', 'late', 'half_day']).nullable(),
  periodsToday: z.number().int().min(0),
}).strict()
const coverPeriodSchema = z.object({
  sectionId: z.string(),
  sectionName: z.string(),
  classPeriodId: z.string(),
  periodName: z.string().nullable(),
  startTime: timeSchema.nullable(),
  endTime: timeSchema.nullable(),
})
const coverFreeResponseSchema = z.object({
  schoolId: z.string(),
  date: dateSchema,
  period: coverPeriodSchema.strict(),
  signIn: coverSignInSourceSchema,
  free: z.array(coverFreeStaffSchema),
}).strict()
const coverOfferResponseSchema = coverPeriodSchema.extend({
  offerId: z.string(),
  schoolId: z.string(),
  date: dateSchema,
  absentStaffId: z.string().nullable(),
  offeredTo: z.array(z.object({ staffId: z.string(), name: z.string().nullable() })),
  status: z.enum(['open', 'taken', 'withdrawn']),
  substitute: z.object({ staffId: z.string(), name: z.string().nullable(), acceptedAt: z.string() }).nullable(),
  offeredAt: z.string(),
  withdrawnAt: z.string().nullable(),
  version: z.number().int().min(1),
}).strict()
const coverOfferListResponseSchema = z.object({ schoolId: z.string(), date: dateSchema, items: z.array(coverOfferResponseSchema) }).strict()
const createCoverOfferSchema = z.object({
  schoolId: z.string().uuid(),
  date: dateSchema.optional(),
  sectionId: z.string().uuid(),
  classPeriodId: z.string().trim().min(1).max(100).regex(/^[^#]+$/),
  staffIds: z.array(z.string().uuid()).min(1).max(20),
}).strict()

/** The fields asked for on #2392, taken off so the rest is held to PR 2461. */
const ASKED_FREE = ['freeUntil', 'knows', 'teaches', 'subject']
const ASKED_PERIOD = ['teacher', 'teacherSignedIn', 'attendanceTakenIn']
const without = <T extends object>(o: T, keys: string[]) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)))
const asPr = (free: ReturnType<typeof coverFree>) => ({ ...free, period: without(free.period, ASKED_PERIOD), free: free.free.map((f) => without(f, ASKED_FREE)) })
const offerAsPr = (o: object) => without(o, ['remindedAt'])

const call = (method: string, path = '', body?: unknown) => fetch(new URL(`/api/academics/cover-offers${path}`, window.location.href), { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })

describe('the sample school\'s cover answers hold to PR 2461', () => {
  const p = coverPeriod()
  const free = `?schoolId=${SAMPLE.school.id}&view=free&sectionId=${p.sectionId}&classPeriodId=${p.classPeriodId}`

  it('who is free: the PR\'s shape, and the asked fields only as extensions', async () => {
    server.use(...coverHandlers({ persona: 'principal' }))
    const body = await (await call('GET', free)).json()
    expect(() => coverFreeResponseSchema.parse(asPr(body))).not.toThrow()
    expect(body.free.map((f: { name: string }) => f.name)).toEqual(['Elena Cooper', 'Kyle Lindgren', 'Gary Park'])
    expect(body.period).toMatchObject({ sectionName: 'Grade 6 A', periodName: 'Period 2', startTime: '10:15', endTime: '11:00' })
  })

  it('the drawn offers and every write answer in the PR\'s offer shape', async () => {
    for (const o of [drawnOffer('asked'), drawnOffer('covered')]) expect(() => coverOfferResponseSchema.parse(o)).not.toThrow()
    server.use(...coverHandlers({ persona: 'admin' }))
    const ask = { schoolId: SAMPLE.school.id, sectionId: p.sectionId, classPeriodId: p.classPeriodId, staffIds: [coverFree().free[0].staffId] }
    expect(() => createCoverOfferSchema.parse(ask)).not.toThrow()
    const made = await call('POST', '', ask)
    expect(made.status).toBe(201)
    const offer = await made.json()
    expect(() => coverOfferResponseSchema.parse(offerAsPr(offer))).not.toThrow()
    for (const action of ['remind', 'withdraw']) {
      const r = await call('PATCH', `/${offer.offerId}?schoolId=${SAMPLE.school.id}`, { action })
      const answer = await r.json()
      expect(() => coverOfferResponseSchema.parse(offerAsPr(answer))).not.toThrow()
    }
    const list = await (await call('GET', `?schoolId=${SAMPLE.school.id}`)).json()
    expect(() => coverOfferListResponseSchema.parse({ ...list, items: list.items.map(offerAsPr) })).not.toThrow()
  })

  it('a teacher may not see who is free', async () => {
    server.use(...coverHandlers({ persona: 'teacher' }))
    const r = await call('GET', free)
    expect(r.status).toBe(403)
    expect((await r.json()).code).toBe('COVER_LEADERS_ONLY')
  })
})
