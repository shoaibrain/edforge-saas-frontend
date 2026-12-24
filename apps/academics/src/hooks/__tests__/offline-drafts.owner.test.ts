/**
 * S1-10: a roll call or mark sheet kept on the device names its user and
 * tenant; a reader ignores one that is not its own, and sign-out can send
 * the roll calls this user left unsent.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../services/academics.service', () => ({ recordBulkSectionAttendance: vi.fn() }))

import { recordBulkSectionAttendance } from '../../services/academics.service'
import { setStorageOwnerSource, unsentRollCallKeys } from '@edforge/config/user-storage'
import { readDraft, writeDraft } from '../../components/exams/detail/marks/mark-draft'
import { sendStoredRollCalls } from '../useOfflineAttendance'

const bulk = recordBulkSectionAttendance as unknown as ReturnType<typeof vi.fn>
let who: { userId: string; tenantId: string } | null = { userId: 'teacher-1', tenantId: 'tenant-1' }
const ROLL = 'attendance:sch-1:sec-1:2026-12-06'
const roll = (owner: unknown, entries = [{ studentId: 's1', status: 'absent', notes: '' }, { studentId: 's2', status: 'present', notes: '' }]) =>
  JSON.stringify({ entries, lastSavedAt: null, dirty: true, owner })

beforeEach(() => {
  localStorage.clear()
  who = { userId: 'teacher-1', tenantId: 'tenant-1' }
  setStorageOwnerSource(() => who)
  bulk.mockReset()
})
afterEach(() => setStorageOwnerSource(() => null))

describe('mark drafts carry their owner', () => {
  it('reads back its own draft, and not one another user wrote', () => {
    writeDraft('exam-marks:ex-1:ec-1:6', { e1: { total: '40' } } as never)
    expect(JSON.parse(localStorage.getItem('exam-marks:ex-1:ec-1:6') ?? '{}').owner).toEqual({ userId: 'teacher-1', tenantId: 'tenant-1' })
    expect(readDraft('exam-marks:ex-1:ec-1:6')).toEqual({ e1: { total: '40' } })

    who = { userId: 'admin-1', tenantId: 'tenant-1' }
    expect(readDraft('exam-marks:ex-1:ec-1:6')).toEqual({})
    who = { userId: 'teacher-1', tenantId: 'tenant-2' }
    expect(readDraft('exam-marks:ex-1:ec-1:6')).toEqual({})
  })
})

describe('sendStoredRollCalls', () => {
  it('sends this user\'s unsent roll call by its school, classroom and day, and marks it sent', async () => {
    localStorage.setItem(ROLL, roll(who))
    bulk.mockResolvedValue({ errors: [] })

    await sendStoredRollCalls()

    expect(bulk).toHaveBeenCalledWith({
      schoolId: 'sch-1',
      sectionId: 'sec-1',
      date: '2026-12-06',
      records: [
        { studentId: 's1', status: 'absent', notes: undefined, excuseReason: undefined },
        { studentId: 's2', status: 'present', notes: undefined, excuseReason: undefined },
      ],
      mutationId: expect.any(String),
    })
    expect(unsentRollCallKeys()).toEqual([])
  })

  it.each(['conflict', 'refused'] as const)('keeps a row the server answers %s, so sign-out asks before it goes', async (result) => {
    localStorage.setItem(ROLL, roll(who))
    bulk.mockResolvedValue({ errors: [], outcomes: [{ studentId: 's1', result: 'created' }, { studentId: 's2', result }] })

    await sendStoredRollCalls()

    expect(unsentRollCallKeys()).toEqual([ROLL])
    expect(JSON.parse(localStorage.getItem(ROLL) ?? '{}').entries.map((e: { studentId: string }) => e.studentId)).toContain('s2')
  })

  it('keeps what the server refused, and what could not go at all', async () => {
    localStorage.setItem(ROLL, roll(who))
    bulk.mockResolvedValueOnce({ errors: [{ studentId: 's2', error: 'locked' }] })
    await sendStoredRollCalls()
    expect(unsentRollCallKeys()).toEqual([ROLL])
    expect(JSON.parse(localStorage.getItem(ROLL) ?? '{}').entries.map((e: { studentId: string }) => e.studentId)).toEqual(['s2'])

    bulk.mockRejectedValueOnce(new Error('offline'))
    await sendStoredRollCalls()
    expect(unsentRollCallKeys()).toEqual([ROLL])
  })

  it('parks a roll call the server refuses, and never sends a parked one again (edforge#1669)', async () => {
    localStorage.setItem(ROLL, roll(who))
    bulk.mockRejectedValueOnce({ response: { status: 422, data: { statusCode: 422, code: 'SECTION_CLOSED', message: 'closed' } } })
    await sendStoredRollCalls()
    expect(JSON.parse(localStorage.getItem(ROLL) ?? '{}').parked).toMatchObject({ status: 422, code: 'SECTION_CLOSED' })
    expect(unsentRollCallKeys()).toEqual([ROLL])
    await sendStoredRollCalls()
    expect(bulk).toHaveBeenCalledTimes(1)
  })

  it('never sends another user\'s roll call', async () => {
    localStorage.setItem(ROLL, roll({ userId: 'admin-1', tenantId: 'tenant-1' }))
    await sendStoredRollCalls()
    expect(bulk).not.toHaveBeenCalled()
    expect(unsentRollCallKeys()).toEqual([])
  })
})
