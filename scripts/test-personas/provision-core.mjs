/**
 * Create the non-admin agent personas at one test school and finish each
 * first sign-in. Shared by provision.mjs (Node) and the browser bootstrap.
 * `call(method, path, body)` performs an API call as a TenantAdmin and throws
 * on a non-2xx answer. Idempotent: existing accounts are kept, a missing
 * school role is added, nothing is deleted.
 */
import { EMAIL_PREFIX, PERSONAS, derivePassword, personaEmail, signInPersona } from './lib.mjs'

export async function provisionPersonas({ bundle, call, schoolCode = 'QASARAS', dryRun = false, log = () => {} }) {
  const schools = (await call('GET', '/schools')).items ?? []
  const school = schools.find((s) => s.schoolCode === schoolCode)
  if (!school) throw new Error(`No school with code ${schoolCode} on the test tenant`)
  const schoolId = school.schoolId

  const findUser = async (email) => {
    const page = await call('GET', `/users?search=${encodeURIComponent(email)}&limit=20`)
    return (page.items ?? []).find((u) => String(u.email).toLowerCase() === email.toLowerCase())
  }

  let students
  const candidateStudents = async () => {
    students ??= (await call('GET', `/academics/students?schoolId=${schoolId}&search=${encodeURIComponent('QA Student')}&limit=10`)).items ?? []
    if (!students.length) throw new Error('No "QA Student" record at the test school for the student/parent accounts')
    return students
  }

  const create = async (persona, spec, email) => {
    const temporaryPassword = await derivePassword(bundle.seed, persona, 'temporary')
    const base = { email, firstName: spec.firstName, lastName: spec.lastName, temporaryPassword }
    if (spec.kind === 'user') {
      return call('POST', '/users', { ...base, globalRole: 'TenantUser', ...(spec.staffRole ? { schoolId, staffRole: spec.staffRole } : {}) })
    }
    let lastErr
    for (const s of await candidateStudents()) {
      try {
        const path = spec.kind === 'student' ? '/users/student-accounts' : '/users/parent-accounts'
        const created = await call('POST', path, { ...base, schoolId, studentId: s.studentId })
        if (spec.kind === 'parent') {
          const guardians = (await call('GET', `/academics/students/${s.studentId}?schoolId=${schoolId}`)).guardians ?? []
          if (!guardians.some((g) => g.email?.toLowerCase() === email.toLowerCase())) {
            await call('PATCH', `/academics/students/${s.studentId}?schoolId=${schoolId}`, {
              guardians: [...guardians, { relationship: 'mother', firstName: 'Agent', lastName: 'Parent', email, isPrimary: guardians.length === 0, hasPortalAccess: false }],
            }).catch((err) => log(`parent: guardian record not added (${err.message})`))
          }
          await call('POST', `/academics/students/${s.studentId}/link-guardian?schoolId=${schoolId}`, { userId: created.userId, guardianEmail: email }).catch(
            (err) => log(`parent: guardian link not confirmed (${err.message})`),
          )
        }
        return created
      } catch (err) {
        lastErr = err
      }
    }
    throw lastErr
  }

  const results = {}
  for (const [persona, spec] of Object.entries(PERSONAS)) {
    if (persona === 'admin') continue
    const email = personaEmail(persona, bundle.generation)
    try {
      let user = await findUser(email)
      let outcome = user ? 'exists' : 'created'
      if (!user) {
        if (dryRun) {
          results[persona] = 'would create'
          continue
        }
        user = await create(persona, spec, email)
      }
      const roles = (await call('GET', `/users/${user.userId}/roles`)).schoolRoles ?? []
      const hasRole = roles.some(
        (r) => r.schoolId === schoolId && r.isActive !== false && (r.role === spec.schoolRole || r.roles?.includes(spec.schoolRole)),
      )
      if (!hasRole) {
        if (dryRun) outcome += ', would add role'
        else {
          await call('POST', `/users/${user.userId}/roles`, { schoolId, role: spec.schoolRole })
          outcome += ', role added'
        }
      }
      if (!dryRun) {
        await signInPersona(bundle, persona)
        outcome += ', sign-in ok'
      }
      results[persona] = outcome
    } catch (err) {
      results[persona] = `FAILED ${err.message}`
    }
    log(`${persona}: ${results[persona]}`)
  }
  return results
}

/**
 * Deactivate agent persona accounts from other generations (a reset leaves
 * the old ones behind). Only `success+edf-agent-` addresses are touched.
 */
export async function retireOldGenerations({ bundle, call }) {
  const current = new Set(Object.keys(PERSONAS).map((p) => personaEmail(p, bundle.generation).toLowerCase()))
  const page = await call('GET', `/users?search=${encodeURIComponent('edf-agent')}&limit=100`)
  let retired = 0
  for (const u of page.items ?? []) {
    const email = String(u.email ?? '').toLowerCase()
    if (!email.startsWith(EMAIL_PREFIX) || current.has(email) || u.status === 'inactive') continue
    await call('PATCH', `/users/${u.userId}`, { status: 'inactive' })
    retired++
  }
  return retired
}
