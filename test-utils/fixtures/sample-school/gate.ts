/**
 * The morning's gate taps at the sample school, as the gate times screen draws
 * them: staff by first tap, Grade 9 A by name, and every other student at or
 * around the bell.
 */
import { SAMPLE } from './index'

const name = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`
const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

const STAFF_AT: Record<string, number> = { 'Robert Turner': 392, 'Gary Patterson': 398, 'Mary Bennett': 401, 'Diane Sherman': 415, 'Stanley Chavez': 422, 'Dominic Cooper': 560 }
const STAFF_OUT: Record<string, number> = { 'Gary Patterson': 620 }

/** Grade 9 A's first taps; a name with null didn't tap. */
const CLASS_AT: Record<string, number | null> = {
  'Chloe Greene': 528, 'Brady Miller': 533, 'Katherine Miller': 554, 'Scarlett Powell': 545, 'Isabella Russell': 538, 'James Gordon': 546, 'Nora Wright': 531, 'Felix Singh': 574, 'June Myers': null,
  'Henry Hernandez': 550, 'Violet Campbell': 536, 'Diego Thompson': 581, 'Liam Graham': 547, 'Nathan Smith': null, 'Lucas Hill': 541, 'Miles Torres': 552, 'Logan Jordan': null, 'Theo Washington': 545,
}

export function staffTaps(date: string) {
  const away = new Set([...SAMPLE.staffAway.map((a) => a.staffId), ...SAMPLE.staffNotIn])
  return SAMPLE.staff.flatMap((p, i) => {
    if (away.has(p.id)) return []
    const out = STAFF_OUT[name(p)]
    return [{ schoolId: SAMPLE.school.id, date, personType: 'staff', personId: p.id, firstIn: clock(STAFF_AT[name(p)] ?? 494 + ((i * 7) % 44)), ...(out && { lastOut: clock(out) }) }]
  })
}

export function studentTaps(date: string) {
  return SAMPLE.students.flatMap((s, i) => {
    const named = CLASS_AT[name(s)]
    // Most arrive with the buses around 9:05; about one in seventy comes after the bell, one in seventeen not at all.
    const at = named !== undefined ? named : i % 17 === 5 ? null : i % 71 === 9 ? 575 + (i % 3) * 3 : 510 + ((i * 13) % 56) + ((i % 4 === 0 ? 0 : 1) * 3)
    return at === null ? [] : [{ schoolId: SAMPLE.school.id, date, personType: 'student', personId: s.id, firstIn: clock(at), ...(name(s) === 'Henry Hernandez' && { lastOut: '10:00' }) }]
  })
}
