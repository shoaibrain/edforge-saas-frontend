import { describe, expect, it, vi } from 'vitest'
import { listSpecProblems, visibleFields } from '@edforge/ui'
import { leaveListSpec } from '../leave-spec'

const spec = leaveListSpec((key) => key, { today: '2026-12-01', canDecide: true, onApprove: vi.fn(), onReview: vi.fn(), onTurnDown: vi.fn(), classesOf: () => null })

describe('the Leave ListSpec (S8-08)', () => {
  it('is sound; who, when and the answer stay, Type gives way to Quick look, Classrooms to a tablet', () => {
    expect(listSpecProblems(spec)).toEqual([])
    expect(visibleFields(spec.fields, { layout: 'desktop' }).map((f) => f.id)).toEqual(['person', 'when', 'type', 'classes', 'answer'])
    expect(visibleFields(spec.fields, { layout: 'tablet' }).map((f) => f.id)).toEqual(['person', 'when', 'type', 'answer'])
    expect(visibleFields(spec.fields, { layout: 'desktop', quickLook: true }).map((f) => f.id)).toEqual(['person', 'when', 'answer'])
  })
})
