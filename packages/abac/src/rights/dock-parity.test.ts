/**
 * The dock a page draws (`@edforge/config/dock`) and the rights behind it
 * (`KIND_RIGHTS`) are two copies of one approved contract. This holds them
 * together: a job the dock draws is one the person may do, and the other way.
 */
import { describe, expect, it } from 'vitest'
import { dockFor, dockKinds, dockMore, type DockRole } from '@edforge/config/dock'
import { actionId, KIND_IDS } from './design-words'
import { KIND_RIGHTS } from './kinds'
import { canCreate, dockJob, moreActions, type RightsContext } from './rights'

const ROLES: DockRole[] = ['admin', 'principal', 'vice-principal', 'teacher', 'accountant', 'parent', 'student', 'staff', 'nurse', 'warden', 'driver', 'helper', 'librarian', 'caretaker']
const personOf = (role: DockRole): RightsContext => (role === 'self' ? { personas: ['staff'], self: true } : { personas: [role] })
const jobsOf = (slots: ReturnType<typeof dockFor>) => (slots ?? []).flatMap((slot) => (slot.type === 'job' ? [slot] : []))

describe('the dock and the rights agree', () => {
  it('on the kinds', () => {
    expect(dockKinds().map((kind) => KIND_IDS[kind]).sort()).toEqual(Object.keys(KIND_RIGHTS).sort())
  })

  describe.each(dockKinds().map((kind) => [kind, KIND_IDS[kind]] as const))('%s', (kind, id) => {
    const states = ['default', 'a-state-nobody-named', ...new Set(Object.values(KIND_RIGHTS[id].job).flatMap((byState) => Object.keys(byState ?? {})))]

    // `self` is a place, not a person: a staff member on a record about them.
    const aboutStaff = 'self' in KIND_RIGHTS[id].job || 'self' in KIND_RIGHTS[id].more
    it.each(aboutStaff ? [...ROLES, 'self' as const] : ROLES)('%s', (role) => {
      const person = personOf(role)
      for (const device of ['phone', 'ipad'] as const) {
        const list = dockFor({ shape: 'list', kind, role, device })
        if (list) expect(jobsOf(list).length > 0, `create on ${device}`).toBe(canCreate(id, person))
        for (const state of states) {
          const record = dockFor({ shape: 'record', kind, role, device, state })
          if (!record) continue
          const drawn = jobsOf(record)
          const job = dockJob(id, state, person)
          const [filled, quiet] = job?.quiet ? [undefined, job.actions[0]] : [job?.actions[0], job?.actions[1]]
          const idOf = (style: string) => drawn.filter((slot) => slot.style === style).map((slot) => actionId(slot.job))
          expect({ filled: idOf('filled'), quiet: idOf('quiet') }, `${state} on ${device}`).toEqual({ filled: filled ? [filled] : [], quiet: quiet ? [quiet] : [] })
        }
      }
      expect(moreActions(id, person), 'More').toEqual(dockMore(kind, role).map(actionId))
    })
  })
})
