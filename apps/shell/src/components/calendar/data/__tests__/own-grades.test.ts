import { QueryClient } from '@tanstack/react-query'
import { beforeEach, expect, it, vi } from 'vitest'
import { ownGrades } from '../own-grades'

const apiGet = vi.hoisted(() => vi.fn())
vi.mock('../../../../lib/api', () => ({ apiGet }))

beforeEach(() => {
  apiGet.mockReset()
  apiGet.mockImplementation(async (path: string) =>
    path === '/academics/sections/summary' ? { items: [{ gradeLevel: '9' }, { gradeLevel: '10' }, { gradeLevel: '9' }] } : { items: [{ currentGradeLevel: '3' }, { currentGradeLevel: '8' }, {}] },
  )
})
const of = (...personas: string[]) => ownGrades(new QueryClient(), 'alder-ridge', personas)

it('is every grade for leaders and for staff with no classes, without a read', async () => {
  expect([await of('principal'), await of('principal', 'teacher'), await of('nurse')]).toEqual([null, null, null])
  expect(apiGet).not.toHaveBeenCalled()
})

it('is the grades a teacher teaches, a parent’s children are in, and a student is in', async () => {
  expect(await of('teacher')).toEqual(['9', '10'])
  expect(await of('parent')).toEqual(['3', '8'])
  expect(await of('student')).toEqual(['3'])
})

it('is both for a teacher who is a parent here', async () => {
  expect(await of('teacher', 'parent')).toEqual(['9', '10', '3', '8'])
})
