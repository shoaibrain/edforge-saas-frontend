import { beforeEach, describe, expect, it, vi } from 'vitest'
import { addEvent, type NewEvent } from '../add-event'

const api = vi.hoisted(() => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))
vi.mock('../../../../lib/api', () => api)

const event: NewEvent = { kind: 'school', title: 'Science fair judging', date: '2027-02-11', isAllDay: false, startTime: '12:30', endTime: '13:00', audience: 'whole_school' }
const DAY = '/schools/s1/calendar-dates/2027-02-11'

beforeEach(() => {
  for (const call of Object.values(api)) call.mockReset().mockResolvedValue(undefined)
  api.apiPost.mockResolvedValue({ eventKey: 'k 1' })
})

describe('adding an event', () => {
  it('sends it on its own under one key, and Undo takes only that one back', async () => {
    const undo = await addEvent('s1', event, 'key-1')
    expect(api.apiPost).toHaveBeenCalledWith('/schools/s1/calendar-events', event, { headers: { 'Idempotency-Key': 'key-1' } })
    await undo()
    expect(api.apiDelete).toHaveBeenCalledWith(`${DAY}/events/k%201`)
    expect(api.apiPatch).not.toHaveBeenCalled()
  })

  it('names a staff meeting as the server does', async () => {
    await addEvent('s1', { ...event, kind: 'meeting', audience: 'staff' }, 'key')
    expect(api.apiPost.mock.calls[0]![1]).toMatchObject({ kind: 'staff_meeting', audience: 'staff' })
  })
})

describe('a day with no school', () => {
  const off: NewEvent = { kind: 'holiday', title: 'Snow day', date: '2027-02-11', isAllDay: true, audience: 'whole_school' }
  const had = [{ eventType: 'other', description: 'Science fair set-up' }]

  it('closes the day and keeps what it already holds; Undo puts it back', async () => {
    api.apiGet.mockResolvedValue({ items: [{ date: '2027-02-11', isInstructionalDay: true, calendarEvents: had }] })
    const undo = await addEvent('s1', off, 'key')
    expect(api.apiPatch).toHaveBeenCalledWith(DAY, { isInstructionalDay: false, calendarEvents: [...had, { eventType: 'holiday', isAllDay: true, description: 'Snow day' }] })
    await undo()
    expect(api.apiPatch).toHaveBeenLastCalledWith(DAY, { isInstructionalDay: true, calendarEvents: had })
    expect(api.apiPost).not.toHaveBeenCalled()
  })

  it('is not written twice when it was sent before', async () => {
    api.apiGet.mockResolvedValue({ items: [{ date: '2027-02-11', isInstructionalDay: false, calendarEvents: [{ eventType: 'holiday', description: 'Snow day' }] }] })
    await addEvent('s1', off, 'key')
    expect(api.apiPatch).not.toHaveBeenCalled()
  })
})
