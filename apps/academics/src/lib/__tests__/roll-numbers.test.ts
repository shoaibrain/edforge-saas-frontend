import { describe, expect, it } from 'vitest'
import { AxiosError, type AxiosResponse } from 'axios'
import { numberByName, repeatedRolls, rollNumberBatches, rollNumberRefusal, rollRows, rollValue } from '../roll-numbers'
import { SECTION_ROLL_NUMBERS_MAX_ITEMS, type RollNumberItem } from '../../types/wave1'

const t = (key: string, o?: Record<string, unknown>) => (o ? `${key} ${JSON.stringify(o)}` : key)
const R = 'classrooms.people.rolls.refusal'

const envelope = (status: number, data: Record<string, unknown>) =>
  new AxiosError('Refused', 'ERR_BAD_REQUEST', undefined, undefined, { status, data: { statusCode: status, timestamp: '2026-11-24T00:00:00Z', ...data } } as AxiosResponse)

const student = (studentId: string, studentName: string, rollNumber?: string) => ({
  studentId,
  studentName,
  studentNumber: `S-${studentId}`,
  currentGradeLevel: '5',
  sectionId: 'sec-1',
  enrolledAt: '2026-05-12',
  ...(rollNumber && { rollNumber }),
})

describe('rollRows', () => {
  it('lists numbered students in roll order, numbers compared as numbers, then the rest by name', () => {
    const rows = rollRows([student('a', 'Mina'), student('b', 'Asha', '10'), student('c', 'Bina', '2'), student('d', 'Anil')])
    expect(rows.map((r) => [r.name, r.saved])).toEqual([
      ['Bina', '2'],
      ['Asha', '10'],
      ['Anil', null],
      ['Mina', null],
    ])
  })
})

describe('rollValue', () => {
  it('trims, and an empty box clears the roll', () => {
    expect(rollValue(' 7 ')).toBe('7')
    expect(rollValue('   ')).toBeNull()
  })
})

describe('numberByName', () => {
  it('gives 1 to N in name order', () => {
    const rows = rollRows([student('a', 'Mina', '4'), student('b', 'Asha'), student('c', 'Bina')])
    expect(numberByName(rows)).toEqual({ b: '1', c: '2', a: '3' })
  })
})

describe('repeatedRolls', () => {
  it('names every holder of a roll given twice, ignoring case, and skips cleared rolls', () => {
    const repeats = repeatedRolls(new Map<string, string | null>([['a', '5A'], ['b', '5a'], ['c', '6'], ['d', null], ['e', null]]))
    expect(Object.fromEntries(repeats)).toEqual({ a: ['b'], b: ['a'] })
  })
})

describe('rollNumberBatches', () => {
  const many = (n: number): RollNumberItem[] => Array.from({ length: n }, (_, i) => ({ studentId: `s${i}`, rollNumber: String(i + 1) }))

  it('sends nothing without changes, and up to 98 changes in one request', () => {
    expect(rollNumberBatches(new Map(), [])).toEqual([])
    const changes = many(SECTION_ROLL_NUMBERS_MAX_ITEMS)
    expect(rollNumberBatches(new Map(), changes)).toEqual([changes])
  })

  it('splits more than 98 changes into requests of at most 98', () => {
    const changes = many(205)
    const batches = rollNumberBatches(new Map(), changes)
    expect(batches.map((b) => b.length)).toEqual([98, 98, 9])
    expect(batches.flat()).toEqual(changes)
  })

  it('across several requests, first clears a student whose current roll goes to someone else', () => {
    const changes = many(100)
    // s0 (now 99) and s98 (now 1) swap: s0 → 1 goes in the first request, s98 → 99 in the second.
    const saved = new Map<string, string | null>([['s0', '99'], ['s98', '1']])
    changes[98] = { studentId: 's98', rollNumber: '99' }
    changes[0] = { studentId: 's0', rollNumber: '1' }
    const batches = rollNumberBatches(saved, changes, 98)
    expect(batches[0]).toEqual([
      { studentId: 's0', rollNumber: null },
      { studentId: 's98', rollNumber: null },
    ])
    expect(batches.slice(1).flat()).toEqual(changes)
    expect(batches.every((b) => b.length <= 98)).toBe(true)
  })

  it('a student cleared for good is not sent twice', () => {
    const changes = [...many(99), { studentId: 'old', rollNumber: null }]
    const saved = new Map<string, string | null>([['old', '1']])
    const batches = rollNumberBatches(saved, changes, 98)
    expect(batches[0]).toEqual([{ studentId: 'old', rollNumber: null }])
    expect(batches.slice(1).flat()).toEqual(many(99))
  })
})

describe('rollNumberRefusal', () => {
  const names: Record<string, string> = { a: 'Asha', b: 'Bina' }
  const nameOf = (id: string) => names[id] ?? 'another student'

  it('says the feature is off', () => {
    const err = envelope(409, { code: 'ROLL_NUMBERS_DISABLED', message: 'Roll numbers are not turned on for this tenant (POL-A1)', meta: { flag: 'acadRollNumbers' } })
    expect(rollNumberRefusal(err, t, nameOf)).toEqual({ text: `${R}.disabled`, reload: false })
  })

  it('names who holds a taken roll, and reloads', () => {
    const err = envelope(409, { code: 'ROLL_NUMBER_TAKEN', message: 'taken', meta: { taken: [{ rollNumber: '4', studentIds: ['a', 'zz'] }] } })
    expect(rollNumberRefusal(err, t, nameOf)).toEqual({
      text: `${R}.taken ${JSON.stringify({ list: `${R}.takenBy ${JSON.stringify({ roll: '4', names: 'Asha, another student' })}` })}`,
      reload: true,
    })
  })

  it('reloads when the rolls or the roster changed meanwhile', () => {
    expect(rollNumberRefusal(envelope(409, { code: 'ROLL_NUMBERS_CHANGED', message: 'changed' }), t, nameOf).reload).toBe(true)
    const left = rollNumberRefusal(envelope(400, { code: 'SECTION_STUDENT_NOT_ENROLLED', message: 'gone', meta: { studentIds: ['a'] } }), t, nameOf)
    expect(left).toEqual({ text: `${R}.rosterChanged`, reload: true })
  })

  it('a closed classroom and a classroom outside the caller’s access say so', () => {
    expect(rollNumberRefusal(envelope(409, { code: 'SECTION_CLOSED', message: 'closed' }), t, nameOf).text).toBe(`${R}.closed`)
    expect(rollNumberRefusal(envelope(403, { code: 'SECTION_OUT_OF_SCOPE', message: 'scope' }), t, nameOf).text).toBe(`${R}.outOfScope`)
  })

  it('keeps an unknown code’s message, and a network failure gets plain words', () => {
    expect(rollNumberRefusal(envelope(400, { code: 'SOMETHING_NEW', message: 'Server words' }), t, nameOf).text).toBe('Server words')
    expect(rollNumberRefusal(new AxiosError('Network Error', 'ERR_NETWORK'), t, nameOf).text).toBe(`${R}.failed`)
  })
})
