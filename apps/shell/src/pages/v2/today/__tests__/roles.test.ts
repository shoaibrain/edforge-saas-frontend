import { describe, expect, it } from 'vitest'
import { builtRoles, hasV2Page } from '../../../../config/nav-v2-pages'
import type { V2Role } from '../../../../config/nav-v2'
import NAV from '../../../../config/nav-v2.json'
import { uatPagesDefines } from '../../../../../bundler/uat-build'
import * as contract from '../roles'

const EVERY_ROLE = Object.keys(NAV.personas) as V2Role[]

/** Who is served the new Today by a build made with this environment. */
function served(env: Record<string, string>): V2Role[] {
  const mark = JSON.parse(uatPagesDefines(env, 'https://api.example.test')['import.meta.env.PUBLIC_UAT_PAGES']) as string
  const roles = builtRoles(contract, mark === 'on')
  const source = { roles: roles ? { today: roles } : {}, loaders: { today: async () => ({ default: () => null }) } }
  return EVERY_ROLE.filter((role) => hasV2Page('today', role, source))
}

describe('who gets the new Today', () => {
  it('the admin, the two principals, the teacher, the student, the parent, the accountant, the nurse and the counselor on uat, and no other role', () => {
    expect(EVERY_ROLE.length).toBeGreaterThan(10)
    expect(served({ VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'uat' }).sort()).toEqual(['accountant', 'admin', 'counselor', 'nurse', 'parent', 'principal', 'student', 'teacher', 'vice-principal'])
  })

  it('nobody in production, even built from the same code', () => {
    expect(served({ VERCEL_ENV: 'production', VERCEL_GIT_COMMIT_REF: 'main' })).toEqual([])
    expect(served({ VERCEL_ENV: 'production', VERCEL_GIT_COMMIT_REF: 'uat' })).toEqual([])
  })
})
