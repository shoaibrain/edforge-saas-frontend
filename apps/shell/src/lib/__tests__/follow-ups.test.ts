import { describe, expect, it } from 'vitest'
import type { AttendanceListItemDto } from '@aibrains/shared-types'
import { dialable, followUps } from '../follow-ups'

const rec = (studentId: string, status: string, extra: Partial<AttendanceListItemDto> = {}): AttendanceListItemDto =>
  ({
    attendanceId: `${studentId}-${status}-${extra.classroomName ?? ''}`,
    studentId,
    schoolId: 's1',
    date: '2026-12-07',
    status,
    attendanceType: 'period',
    parentNotified: false,
    locationVerified: false,
    createdAt: '',
    updatedAt: '',
    ...extra,
  }) as AttendanceListItemDto

const mum = { name: 'Gita Shrestha', relationship: 'Mother', phone: '+977 980-1234567', source: 'contact' as const }

describe('followUps', () => {
  it('lists each student once, absent first then late, by name', () => {
    const rows = followUps([
      rec('b', 'late', { studentName: 'Bina' }),
      rec('a', 'absent', { studentName: 'Asha', classroomName: 'Grade 5 A', guardianContact: mum }),
      rec('c', 'tardy', { studentName: 'Chandra' }),
      rec('z', 'present', { studentName: 'Zed' }),
    ])
    expect(rows.map((r) => [r.name, r.status])).toEqual([['Asha', 'absent'], ['Bina', 'late'], ['Chandra', 'late']])
    expect(rows[0]).toMatchObject({ classrooms: ['Grade 5 A'], contact: mum })
  })

  it('counts a student absent from any period as absent, naming each classroom once', () => {
    const rows = followUps([
      rec('a', 'late', { studentName: 'Asha', classroomName: 'Maths' }),
      rec('a', 'absent', { studentName: 'Asha', classroomName: 'Science' }),
      rec('a', 'absent', { studentName: 'Asha', classroomName: 'Maths' }),
    ])
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ status: 'absent', classrooms: ['Maths', 'Science'] })
  })

  it('keeps null (no guardian on file) apart from undefined (not sent)', () => {
    const rows = followUps([rec('a', 'absent', { studentName: 'A', guardianContact: null }), rec('b', 'absent', { studentName: 'B' })])
    expect(rows[0]!.contact).toBeNull()
    expect(rows[1]!.contact).toBeUndefined()
  })
})

describe('dialable', () => {
  it('keeps the digits and a leading plus', () => {
    expect(dialable('+977 980-1234567')).toBe('+9779801234567')
    expect(dialable('(01) 445 566')).toBe('01445566')
  })
  it('is null with no digits', () => {
    expect(dialable(null)).toBeNull()
    expect(dialable('n/a')).toBeNull()
    expect(dialable(undefined)).toBeNull()
  })
})
