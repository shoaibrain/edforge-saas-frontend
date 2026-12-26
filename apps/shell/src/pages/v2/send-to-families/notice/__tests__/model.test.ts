import { describe, expect, it } from 'vitest'
import { EMPTY_DRAFT, createBody, draftOf, instantAt, wallOf } from '../model'
import type { NoticeResponseDto } from '@aibrains/shared-types'

const DENVER = 'America/Denver'

describe('a notice’s times are the school’s, whatever zone the browser is in', () => {
  it('reads a wall-clock time in the school’s zone', () => {
    expect(instantAt('2027-02-12', '07:00', DENVER).toISOString()).toBe('2027-02-12T14:00:00.000Z')
    expect(instantAt('2027-03-15', '07:00', DENVER).toISOString()).toBe('2027-03-15T13:00:00.000Z')
    expect(instantAt('2027-02-12', '07:00', 'Asia/Kathmandu').toISOString()).toBe('2027-02-12T01:15:00.000Z')
  })

  it('gives the school’s day and time back for an instant', () => {
    expect(wallOf(new Date('2027-02-13T05:30:00.000Z'), DENVER)).toEqual({ day: '2027-02-12', time: '22:30' })
  })

  it('sends a scheduled notice at the school’s 7:00 AM and takes it down at the end of the school’s day', () => {
    const body = createBody({ ...EMPTY_DRAFT, title: 'T', body: 'B', when: 'later', day: '2027-02-12', time: '07:00', takeDown: '2027-02-16' }, false, DENVER)
    expect(body.publishAt).toBe('2027-02-12T14:00:00.000Z')
    expect(body.expiresAt).toBe('2027-02-17T06:59:00.000Z')
  })

  it('reads a saved scheduled notice back as the school’s day and time', () => {
    const n = { title: 'T', body: 'B', audience: 'school', status: 'draft', publishAt: '2027-02-12T14:00:00.000Z', expiresAt: '2027-02-17T06:59:00.000Z', requiresAck: false } as NoticeResponseDto
    expect(draftOf(n, DENVER)).toMatchObject({ when: 'later', day: '2027-02-12', time: '07:00', takeDown: '2027-02-16' })
  })
})
