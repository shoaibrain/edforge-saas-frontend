/**
 * Service-URL guard for the portal-account endpoints. Pins the exact apiPost
 * URLs against the deployed API-B routes: the student login and the guardian
 * link repair, both on academics.
 *
 * These calls once shipped with an `/identity` prefix that does not exist in
 * the deployed spec, so API Gateway fell through to IAM auth and returned 403 —
 * which the shell surfaced as an "Access Denied" toast, misattributing a
 * routing bug as a permissions problem.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../lib/api', () => ({
  api: {},
  apiGet: vi.fn().mockResolvedValue({}),
  apiPost: vi.fn().mockResolvedValue({}),
  apiPatch: vi.fn().mockResolvedValue({}),
  apiDelete: vi.fn().mockResolvedValue({}),
}))

import { apiPost } from '../../lib/api'
import { createStudentAccount, repairGuardianLink } from '../academics.service'

const post = apiPost as unknown as ReturnType<typeof vi.fn>

const SCHOOL = 'sch-1'
const STUDENT = 'stu-1'

describe('portal account service URLs', () => {
  beforeEach(() => vi.clearAllMocks())

  it('repairGuardianLink → POST /academics/students/:id/guardians/:guardianId/repair-link?schoolId= with no body', async () => {
    await repairGuardianLink(STUDENT, 'grd-1', SCHOOL)
    expect(post).toHaveBeenCalledWith(`/academics/students/${STUDENT}/guardians/grd-1/repair-link?schoolId=${SCHOOL}`)
  })

  it('createStudentAccount → POST /academics/students/:id/account?schoolId= with the email only', async () => {
    await createStudentAccount(STUDENT, SCHOOL, { email: 'student@example.com' })
    expect(post).toHaveBeenCalledWith(`/academics/students/${STUDENT}/account?schoolId=${SCHOOL}`, { email: 'student@example.com' })
  })

  it('createStudentAccount without an email sends an empty body, so the record email is used', async () => {
    await createStudentAccount(STUDENT, SCHOOL, {})
    expect(post).toHaveBeenCalledWith(`/academics/students/${STUDENT}/account?schoolId=${SCHOOL}`, {})
  })

  it('no portal-account URL carries an /identity prefix or goes to /users', async () => {
    await repairGuardianLink(STUDENT, 'grd-1', SCHOOL)
    await createStudentAccount(STUDENT, SCHOOL, {})
    for (const [url] of post.mock.calls) {
      expect(url).not.toMatch(/^\/identity\//)
      expect(url).not.toMatch(/^\/users\//)
    }
  })
})
