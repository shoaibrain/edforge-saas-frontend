/**
 * Cover a class on the US sample school (#2392, edforge PR 2461 at 3f0e222, with the frontend's
 * asks on it: assign, release, remind, and the free list's knows/teaches/subject/freeUntil and the
 * period's teacher, sign-in and attendance). Grade 6 A Art in Period 2 waits for Paige Lawson; the
 * leaders see who is free and ask or assign. `cover-offer.contract.test.ts` holds every answer to
 * the backend's schema.
 *
 * Test only: never import this from application code.
 */
import { http, HttpResponse, type HttpHandler } from 'msw'
import { SAMPLE, name, staffNamed } from '../fixtures/sample-school'
import { at, periodsOn } from '../fixtures/sample-school/day'
import { COVER_AT, COVER_FREE, COVER_WAITING } from '../fixtures/sample-school/drawn'
import type { CoverFree, CoverOffer, CreateCoverOffer } from '../../packages/api-client/src/hooks/kinds/unpublished'

const COVER = '/api/academics/cover-offers'
const TODAY = SAMPLE.now.date
const LEADERS = new Set(['admin', 'principal', 'vice-principal'])

/** The period that waits: Grade 6 A Art in Period 2 today. */
export function coverPeriod() {
  const p = periodsOn(TODAY).find((x) => x.order === COVER_WAITING.period && x.sectionName === SAMPLE.classes.find((c) => c.key === COVER_WAITING.classKey)?.name)
  if (!p) throw new Error('The sample school has no Grade 6 A class in Period 2 today')
  return p
}

export function coverFree(): CoverFree {
  const p = coverPeriod()
  const teacher = staffNamed(COVER_WAITING.teacher)
  return {
    schoolId: SAMPLE.school.id,
    date: TODAY,
    period: {
      sectionId: p.sectionId, sectionName: p.sectionName, classPeriodId: p.classPeriodId, periodName: p.periodName, startTime: p.startTime, endTime: p.endTime,
      teacher: { staffId: teacher.id, name: name(teacher) }, teacherSignedIn: false, attendanceTakenIn: COVER_WAITING.attendanceTakenIn,
    },
    signIn: 'read',
    free: COVER_FREE.map((f) => ({ staffId: staffNamed(f.name).id, name: f.name, attendance: 'present', periodsToday: 3, freeUntil: f.freeUntil, knows: f.knows, teaches: f.teaches, subject: f.subject })),
  }
}

const offerOf = (body: Pick<CreateCoverOffer, 'staffIds' | 'assign'>, n: number, offeredAt: string): CoverOffer => {
  const p = coverPeriod()
  const to = body.staffIds.map((id) => ({ staffId: id, name: COVER_FREE.map((f) => f.name).find((f) => staffNamed(f).id === id) ?? null }))
  const sub = body.assign ? to.find((t) => t.staffId === body.assign) : undefined
  return {
    offerId: `cover-${n}`, schoolId: SAMPLE.school.id, date: TODAY,
    sectionId: p.sectionId, sectionName: p.sectionName, classPeriodId: p.classPeriodId, periodName: p.periodName, startTime: p.startTime, endTime: p.endTime,
    absentStaffId: staffNamed(COVER_WAITING.teacher).id, offeredTo: to,
    status: sub ? 'taken' : 'open', substitute: sub ? { staffId: sub.staffId, name: sub.name, acceptedAt: offeredAt } : null,
    offeredAt, withdrawnAt: null, version: 1,
  }
}

/** The offers the states draw: Elena Cooper asked, or covering, from 10:48 AM. */
export function drawnOffer(kind: 'asked' | 'covered'): CoverOffer {
  const elena = staffNamed(COVER_FREE[0].name).id
  return offerOf({ staffIds: [elena], assign: kind === 'covered' ? elena : undefined }, 0, at(TODAY, COVER_AT))
}

const refused = () => HttpResponse.json({ code: 'COVER_LEADERS_ONLY', message: 'Only leaders can arrange cover' }, { status: 403 })

/** The cover routes for one persona, holding the day's offers as the sheet makes them. */
export function coverHandlers({ persona, offers = [], told = true }: { persona?: string; offers?: CoverOffer[]; told?: boolean } = {}): HttpHandler[] {
  const leader = !!persona && LEADERS.has(persona)
  const day = [...offers]
  const now = () => new Date().toISOString()
  return [
    http.get(COVER, ({ request }) => {
      const q = new URL(request.url).searchParams
      if (q.get('view') === 'free') {
        if (!leader) return refused()
        const p = coverPeriod()
        if (q.get('sectionId') !== p.sectionId || q.get('classPeriodId') !== p.classPeriodId) return HttpResponse.json({ code: 'COVER_PERIOD_NOT_FOUND', message: 'No such period today' }, { status: 404 })
        return HttpResponse.json(coverFree())
      }
      return HttpResponse.json({ schoolId: SAMPLE.school.id, date: TODAY, items: leader ? day : [] })
    }),
    http.post(COVER, async ({ request }) => {
      if (!leader) return refused()
      const body = (await request.json()) as CreateCoverOffer
      if (day.some((o) => o.status !== 'withdrawn')) return HttpResponse.json({ code: 'COVER_OFFER_EXISTS', message: 'This period already has an offer' }, { status: 409 })
      const o = offerOf(body, day.length + 1, now())
      day.push(o)
      return HttpResponse.json(o, { status: 201 })
    }),
    http.patch(`${COVER}/:offerId`, async ({ params, request }) => {
      const o = day.find((x) => x.offerId === params.offerId)
      if (!o) return HttpResponse.json({ code: 'COVER_OFFER_NOT_FOUND', message: 'No such offer' }, { status: 404 })
      const body = (await request.json()) as { action: string; staffId?: string }
      if (!leader && body.action !== 'accept') return refused()
      const at = now()
      if (body.action === 'withdraw') Object.assign(o, { status: 'withdrawn', withdrawnAt: at })
      else if (body.action === 'release') Object.assign(o, { status: 'withdrawn', substitute: null, withdrawnAt: at, substituteNotified: told })
      else if (body.action === 'remind') Object.assign(o, { remindedAt: at })
      else {
        const id = body.action === 'assign' ? body.staffId : undefined
        const to = o.offeredTo.find((t) => t.staffId === id) ?? { staffId: id ?? '', name: COVER_FREE.map((f) => f.name).find((f) => staffNamed(f).id === id) ?? null }
        Object.assign(o, { status: 'taken', substitute: { staffId: to.staffId, name: to.name, acceptedAt: at } })
      }
      o.version += 1
      return HttpResponse.json(o)
    }),
  ]
}
