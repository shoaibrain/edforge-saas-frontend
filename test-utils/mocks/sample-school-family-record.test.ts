// @vitest-environment node
// What a parent's page for one child reads from the sample school.
import { getResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { SAMPLE, studentNamed } from '../fixtures/sample-school'
import { sampleSchoolHandlers } from './sample-school'

const S = SAMPLE.school.id
const A = '/api/academics'

async function ask(persona: string, path: string) {
  const res = await getResponse(sampleSchoolHandlers({ persona, drawn: true }), new Request(`http://localhost${path}`), { baseUrl: 'http://localhost' })
  if (!res) throw new Error(`The sample school does not answer ${path}`)
  return { status: res.status, body: await res.json() }
}

describe("a parent's page for one child", () => {
  const ethan = studentNamed('Ethan Carter').id

  it('reads the home address, the health record and the homeroom teacher of their own child', async () => {
    const record = (await ask('parent', `${A}/students/${ethan}?schoolId=${S}`)).body
    expect(record.medicalInfo.conditions).toEqual(['Asthma, mild'])
    expect(record.contactInfo.address.city).toBe('Ridgeton')
    expect((await ask('parent', `${A}/students/${ethan}/leave-requests?schoolId=${S}`)).body.homeroomTeacherName).toBe('Claire Greene')
    expect((await ask('parent', `/api/messages/conversations/recipients?schoolId=${S}`)).body.items).toMatchObject([{ name: 'Claire Greene', about: { studentId: ethan } }])
  })

  it('reads the days of the term and the notes the school sent, which no one else is given', async () => {
    const days = (await ask('parent', `${A}/students/${ethan}/attendance?schoolId=${S}&startDate=2026-11-30&endDate=${SAMPLE.now.date}`)).body.items
    expect(days.filter((d: { status: string }) => d.status === 'absent')).toHaveLength(2)
    for (const path of ['health-room/family', 'incidents/family']) {
      expect((await ask('parent', `${A}/${path}?studentId=${ethan}`)).body.items).toMatchObject([path === 'incidents/family' ? { studentId: ethan, kind: 'care' } : { studentId: ethan }])
      expect((await ask('teacher', `${A}/${path}?studentId=${ethan}`)).status).toBe(403)
    }
  })
})
