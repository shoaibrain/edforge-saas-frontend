/**
 * The sample school's health room on the morning the approved screen draws: two students in the room,
 * one visit still to write, three finished, and one medicine due at midday.
 *
 * Test only: never import this from application code.
 */
import type { HealthVisitDetail, MedicineDueItem } from '@edforge/api-client/hooks'
import { name, relatedId, studentNamed } from '.'
import { at } from './day'

type Told = Partial<Pick<HealthVisitDetail, 'why' | 'whyNote' | 'done' | 'then' | 'family' | 'place'>>

function visit(n: number, full: string, arrived: string, left: string | null, status: HealthVisitDetail['status'], told: Told = {}): HealthVisitDetail {
  const s = studentNamed(full)
  return {
    visitId: relatedId(s.id, `ab00000${n}`),
    studentId: s.id,
    studentName: name(s),
    gradeLevel: s.gradeLevel,
    arrivedAt: arrived,
    leftAt: left,
    status,
    why: null,
    whyNote: null,
    done: [],
    then: null,
    family: null,
    ...told,
  }
}

export function healthDay(date: string) {
  const t = (clock: string) => at(date, clock)
  return {
    date,
    view: 'full' as const,
    room: { beds: 2, chairs: 1, location: 'By the girls’ residence' },
    open: [
      visit(1, 'Ashley Greene', t('10:20'), null, 'resting', { place: { kind: 'bed', number: 1 }, why: 'headache', done: ['rested', 'water'], then: 'stays_to_rest', family: { toldAt: t('10:22'), message: 'Ashley came to the health room with a headache and is resting here.', acknowledgedAt: null } }),
      visit(2, 'Ryan Miller', t('10:45'), null, 'not_written', { place: { kind: 'chair', number: 1 } }),
    ],
    earlier: [
      visit(3, 'Lucy James', t('09:35'), t('09:55'), 'back_in_class', { why: 'stomach_ache', done: ['water', 'rested'], then: 'back_to_class' }),
      visit(4, 'Quinn Wallace', t('09:50'), t('10:00'), 'back_in_class', { why: 'other', whyNote: 'Nosebleed', then: 'back_to_class' }),
      visit(5, 'Samuel Phillips', t('10:05'), t('10:30'), 'back_in_class', { why: 'injury', whyNote: 'Twisted ankle in PE', done: ['ice_pack'], then: 'back_to_class' }),
    ],
    totalToday: 5,
  }
}

/** Only the nurse's day carries reasons: the server cuts them for leaders and an organization admin. */
export function healthDayFor(persona: string | undefined, date: string) {
  const day = healthDay(date)
  if (!persona || persona === 'nurse') return day
  const cut = ({ why, whyNote, done, then, family, ...row }: HealthVisitDetail) => row
  return { ...day, view: 'limited' as const, open: day.open.map(cut), earlier: day.earlier.map(cut) }
}

export function healthMedicine(): MedicineDueItem[] {
  const s = studentNamed('Blake Bennett')
  return [{ orderId: relatedId(s.id, 'ac000001'), studentId: s.id, studentName: name(s), gradeLevel: s.gradeLevel, medicine: 'Inhaler', dose: 'two puffs', instructions: null, writtenBy: 'family', dueTime: '12:30', given: [] }]
}
