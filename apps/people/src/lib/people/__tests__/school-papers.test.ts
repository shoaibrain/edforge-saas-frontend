/** The school's papers: what runs out, how the shelf stands, who may change what, and where a school's send goes. */
import { afterEach, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { QueryClient } from '@tanstack/react-query'

const api = vi.hoisted(() => ({ apiPost: vi.fn() }))
vi.mock('@edforge/api-client', async (orig) => ({ ...(await orig<object>()), ...api }))

import { forgetSends, sendPaper, usePaperSends } from '../paper-sends'
import { allDated, dueWithin, mayAddSchool, mayChangeSchool, maySeeSchoolPapers, midSentence, onRunway, renewsSchool, schoolShelf, yearOn, type SchoolPaper } from '../school-papers'

const TODAY = '2027-02-10'
const paper = (documentId: string, documentType: string, expiresOn?: string, status = 'ready') => ({ documentId, documentType, expiresOn, status }) as SchoolPaper
const expiring = (documentId: string, ownerType: string, ownerId: string, documentType: string, expiresOn: string) => ({ documentId, ownerType, ownerId, documentType, expiresOn }) as Parameters<typeof allDated>[0]['expiring'][number]
const credential = (credentialId: string, staffId: string, expirationDate: string) =>
  ({ credentialId, staffId, expirationDate, credentialTypeDescriptor: 'license', name: 'Teaching license', issuingOrganization: 'State office' }) as Parameters<typeof allDated>[0]['credentials'][number]

afterEach(() => act(forgetSends))

it('lists soonest first, without bus papers or ones already renewed', () => {
  const rows = allDated({
    expiring: [expiring('reg', 'school', 's1', 'school_registration', '2027-03-11'), expiring('old', 'school', 's1', 'fire_safety', '2027-02-20'), expiring('bus', 'vehicle', 'v1', 'vehicle_insurance', '2027-02-12')],
    credentials: [],
    staffIds: new Set(),
    papers: [paper('old', 'fire_safety', '2027-02-20'), paper('new', 'fire_safety', '2028-02-20')],
    today: TODAY,
  })
  expect(rows.map((r) => [r.documentId, r.days])).toEqual([['reg', 29]])
})

it('names a teacher’s licence once when the school keeps a copy, and leaves out people who are not here', () => {
  const rows = allDated({
    expiring: [expiring('copy', 'staff', 'p1', 'licence', '2027-03-23')],
    credentials: [credential('c1', 'p1', '2027-03-23'), credential('c2', 'p2', '2027-04-01'), credential('c3', 'gone', '2027-02-11')],
    staffIds: new Set(['p1', 'p2']),
    papers: [],
    today: TODAY,
  })
  expect(rows.map((r) => [r.staffId, r.documentId, r.issuer])).toEqual([['p1', 'copy', 'State office'], ['p2', undefined, 'State office']])
})

it('warns only within sixty days, run out or not', () => {
  expect(dueWithin([{ days: -6 }, { days: 60 }, { days: 61 }] as unknown as Parameters<typeof dueWithin>[0]).map((r) => r.days)).toEqual([-6, 60])
})

it('stands a file still being checked first, then the kinds in order, and no unfinished send', () => {
  const shelf = schoolShelf([paper('fire', 'fire_safety'), paper('tax', 'tax_registration'), paper('half', 'school_other', undefined, 'pending'), paper('reg', 'school_registration', '2027-03-11'), paper('new', 'school_registration', '2028-03-11', 'scanning')])
  expect(shelf.map((p) => p.documentId)).toEqual(['new', 'reg', 'tax', 'fire'])
  expect(renewsSchool(shelf[0]!, shelf)?.documentId).toBe('reg')
})

it('follows the catalog on who reads, adds and changes', () => {
  expect(maySeeSchoolPapers(['Accountant'])).toBe(true)
  expect(mayAddSchool(['Accountant'])).toEqual([])
  expect(maySeeSchoolPapers(['Teacher'])).toBe(false)
  expect(mayChangeSchool('agreement', ['VicePrincipal'])).toBe(false)
  expect(mayChangeSchool('agreement', ['Principal'])).toBe(true)
  expect(mayChangeSchool('licence', ['Principal'])).toBe(false)
})

it('runs a renewed paper a year on, and keeps the runway’s ends', () => {
  expect(yearOn('2027-03-11')).toBe('2028-03-11')
  expect(yearOn('2028-02-29')).toBe('2029-02-28')
  expect([onRunway(-40), onRunway(0), onRunway(90)]).toEqual([0, (10 / 70) * 100, 100])
})

it('lowers a name inside a sentence unless it holds a number or an acronym', () => {
  expect([midSentence('Registration certificate'), midSentence('Bus 3 contract'), midSentence('IRS letter')]).toEqual(['registration certificate', 'Bus 3 contract', 'IRS letter'])
})

it('sends a school paper to the school’s own papers', async () => {
  api.apiPost.mockRejectedValue(new Error('no'))
  const sends = renderHook(() => usePaperSends('s1', '')).result
  await act(async () => {
    sendPaper({ schoolId: 's1', staffId: '', file: new File(['x'], 'letter.pdf', { type: 'application/pdf' }), details: { documentType: 'school_other' }, replaces: [] }, new QueryClient())
  })
  expect(api.apiPost.mock.calls[0]?.[0]).toBe('/academics/school-documents?schoolId=s1')
  expect(sends.current[0]?.step).toBe('failed')
})
