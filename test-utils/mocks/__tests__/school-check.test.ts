import { describe, expect, it } from 'vitest'
import { schoolProblem } from '../school-check'

const why = (method: string, url: string, body?: unknown) => schoolProblem(method, url, body)?.why ?? null

describe('schoolProblem', () => {
  it('refuses a read that names no school', () => {
    expect(why('GET', '/api/academics/students/s1')).toBe('no schoolId in the query')
    expect(why('GET', 'https://host.test/academics/students/s1?schoolId=a')).toBeNull()
  })

  it('takes the school from the path, the query or a write body as the server reads it', () => {
    expect(why('GET', '/api/finance/schools/a/payment-gateways')).toBeNull()
    expect(why('POST', '/api/academics/grades/record', { schoolId: 'a' })).toBeNull()
    expect(why('POST', '/api/academics/grades/record', {})).toBe('no schoolId')
  })

  it('refuses two different schools, and the same one sent twice in the query', () => {
    expect(why('GET', '/api/finance/schools/a/payment-gateways?schoolId=b')).toBe('two different schools are named')
    expect(why('GET', '/api/academics/students/s1?schoolId=a&schoolId=a')).toBe('schoolId is in the query twice')
  })

  it('prefers a literal route to a parameter, and leaves unlisted requests alone', () => {
    expect(schoolProblem('GET', '/api/academics/students/s1')?.route).toMatch(/^GET \/academics\/students\/:\w+$/)
    expect(why('GET', '/api/nothing/here')).toBeNull()
  })
})
