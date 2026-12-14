import { describe, expect, it } from 'vitest'
import { classroomGuide, parseClassroomGuide } from './classroom-guide'

const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const C = '33333333-3333-4333-8333-333333333333'

describe('the walk through classes from Needs your attention (#1068)', () => {
  it('keeps only a known step and real class ids', () => {
    expect(parseClassroomGuide({ focus: 'teachers', queue: `${A},nope,${B}` })).toEqual({ focus: 'teachers', queue: `${A},${B}` })
    expect(parseClassroomGuide({ focus: 'delete', queue: A })).toEqual({})
  })

  it('says where this class is in the walk and which one opens next', () => {
    const search = { focus: 'teachers' as const, queue: `${A},${B},${C}` }
    expect(classroomGuide(search, B)).toEqual({ focus: 'teachers', position: { at: 2, of: 3 }, next: C, queue: search.queue })
    expect(classroomGuide(search, C)?.next).toBeUndefined()
  })

  it('is no walk on a plain edit, and only a focus on a single class', () => {
    expect(classroomGuide({}, A)).toBeUndefined()
    expect(classroomGuide({ focus: 'week' }, A)).toEqual({ focus: 'week' })
  })
})
