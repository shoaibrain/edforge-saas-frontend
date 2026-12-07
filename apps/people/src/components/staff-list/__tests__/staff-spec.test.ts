import { describe, expect, it } from 'vitest'
import { listSpecProblems, visibleFields } from '@edforge/ui'
import { staffListSpec } from '../staff-spec'

const t = (key: string) => key

describe('the Staff ListSpec (S8-03)', () => {
  it('is sound, and drops columns the board drops on a tablet and beside Quick look', () => {
    const spec = staffListSpec(t, { today: '2026-12-01', directory: false })
    expect(listSpecProblems(spec)).toEqual([])
    expect(visibleFields(spec.fields, { layout: 'desktop' }).map((f) => f.id)).toEqual(['person', 'today', 'classrooms', 'setUp', 'login'])
    expect(visibleFields(spec.fields, { layout: 'tablet' }).map((f) => f.id)).toEqual(['person', 'today', 'login'])
    expect(visibleFields(spec.fields, { layout: 'desktop', quickLook: true }).map((f) => f.id)).toEqual(['person', 'today'])
    expect(spec.rowHref({ id: 'st 1' } as never)).toBe('/people/staff/st%201')
  })

  it('shows the directory only to staff who do not lead the school', () => {
    const spec = staffListSpec(t, { today: '2026-12-01', directory: true })
    expect(listSpecProblems(spec)).toEqual([])
    expect(spec.fields.map((f) => f.id)).toEqual(['person', 'today'])
  })
})
