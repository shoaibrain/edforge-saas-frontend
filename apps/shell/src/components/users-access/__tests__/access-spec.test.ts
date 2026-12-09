import { describe, expect, it, vi } from 'vitest'
import { listSpecProblems, visibleFields } from '@edforge/ui'
import { accessListSpec } from '../access-spec'

const spec = accessListSpec({ t: (key) => key, language: 'en', schoolName: () => undefined, actions: () => null, onOpen: vi.fn() })

describe('the Users & access ListSpec (S8-09)', () => {
  it('is sound; a tablet drops School roles, the drawer drops School roles and Last sign-in', () => {
    expect(listSpecProblems(spec)).toEqual([])
    expect(visibleFields(spec.fields, { layout: 'desktop' }).map((f) => f.id)).toEqual(['person', 'globalRole', 'schoolRoles', 'account', 'lastSignIn', 'actions'])
    expect(visibleFields(spec.fields, { layout: 'tablet' }).map((f) => f.id)).toEqual(['person', 'globalRole', 'account', 'lastSignIn', 'actions'])
    expect(visibleFields(spec.fields, { layout: 'desktop', quickLook: true }).map((f) => f.id)).toEqual(['person', 'account', 'actions'])
    expect(spec.search).toEqual({ server: true })
  })
})
