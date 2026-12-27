// @vitest-environment node
// The reads the Finance counter makes on the sample school.
import { getResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { SAMPLE } from '../fixtures/sample-school'
import { sampleSchoolHandlers } from './sample-school'

const id = (first: string) => SAMPLE.students.find((s) => `${s.firstName} ${s.lastName}` === first)!.id
async function get(path: string) {
  const res = await getResponse(sampleSchoolHandlers({ persona: 'accountant' }), new Request(`http://localhost/api${path}`), { baseUrl: 'http://localhost' })
  return res!.json()
}
const F = `/finance/schools/${SAMPLE.school.id}`

describe('the counter sample data', () => {
  it('marks the three accounts whose families said they would pay today', async () => {
    const { items } = await get(`${F}/student-accounts?sort=daysLate&limit=50`)
    expect(items.filter((a: { promise?: { promisedDate: string } }) => a.promise?.promisedDate === '2027-02-10').map((a: { studentName: string }) => a.studentName).sort()).toEqual(['Chloe Greene', 'Kyle Rivera', 'Summer Porter'])
  })
  it('holds one student’s bills and the sister’s bill not yet due', async () => {
    const family = await get(`/academics/students/${id('Ethan Carter')}/family`)
    expect(family.siblings.map((s: { studentName: string }) => s.studentName)).toContain('Anna Carter')
    expect((await get(`${F}/invoices?studentId=${id('Ethan Carter')}`)).items.map((i: { amountDue: number }) => i.amountDue)).toEqual([4500])
    expect((await get(`${F}/invoices?studentId=${id('Anna Carter')}`)).items.map((i: { amountDue: number }) => i.amountDue)).toEqual([350])
    expect((await get(`${F}/student-accounts?studentId=${id('Anna Carter')}`)).items[0].balance).toBe(350)
  })
})
