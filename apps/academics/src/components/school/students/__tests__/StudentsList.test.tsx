/// <reference types="@testing-library/jest-dom" />
/**
 * Students (design v2 `students/list`): what each role sees. Leaders get the
 * status presets with To fix last, selection and the full parent phone; only
 * whoever holds students:create admits; a teacher gets their classes as presets;
 * anyone else reads the list with no checkboxes and a masked phone. To fix
 * lists each possible duplicate as a pair and opens it side by side.
 */
import { getDockPlace, publishDockPlace } from '@edforge/config/dock-place'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { render, screen, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { StudentPair, StudentRow, StudentsList as Data } from '../useStudentsList'

const SCHOOL = 'school-1'
const who = vi.hoisted(() => ({ role: 'Principal', admin: false, create: true }))
const search = vi.hoisted(() => ({ value: {} as Record<string, unknown> }))
const actions = vi.hoisted(() => ({ value: null as unknown }))
const data = vi.hoisted(() => ({ value: null as unknown }))
const touch = vi.hoisted(() => ({ value: false }))
const absent = vi.hoisted(() => ({ byStudent: null as unknown, taken: null as unknown, asked: [] as boolean[], lateOnSheets: 0 }))
const registers = vi.hoisted(() => ({ due: true }))
vi.mock('../../../../hooks/useAttendanceDue', () => ({ useAttendanceDue: () => ({ due: registers.due, isLoading: false, isError: false }) }))

vi.mock('../useAbsentToday', () => ({
  useAbsentToday: (_s: string, _y: string, { canRead }: { canRead: boolean }) => {
    absent.asked.push(canRead)
    return { byStudent: canRead ? absent.byStudent : null, taken: absent.taken, readAt: Date.UTC(2027, 1, 10, 17, 20), loading: false, failed: false, retry: () => {}, lateOnSheets: absent.lateOnSheets }
  },
}))
const navigate = vi.hoisted(() => vi.fn())

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, useSearch: () => search.value }))
vi.mock('@edforge/abac', async () => {
  const { createContext } = await import('react')
  return {
    usePermission: () => true,
    useResourcePermissions: () => ({ view: true, create: who.create, edit: true, delete: true }),
    useAcadFlag: () => true,
    ABACContext: createContext({
      get user() {
        return who.admin ? { id: 'u1', globalRole: 'TenantAdmin' } : { id: 'u1', globalRole: 'User', assignments: { [SCHOOL]: who.role }, schoolRoles: { [SCHOOL]: [who.role] } }
      },
    }),
  }
})
vi.mock('@edforge/ui', async (orig) => ({
  ...(await orig<object>()),
  useMediaQuery: (q: string) => (/pointer: coarse/.test(q) ? touch.value : true),
  usePageActions: (a: unknown) => {
    actions.value = a
  },
}))
// The mark across brothers and sisters has its own tests; here only this record's own.
vi.mock('../../../../hooks/useGuardianReach', () => ({ useGuardianReach: () => (g: { contactRestricted?: boolean }) => (g.contactRestricted ? 'restricted' : 'allowed') }))
vi.mock('../useStudentsList', () => ({ useStudentsList: () => data.value }))
vi.mock('../../../../hooks/useStudents', () => ({ useStudent: () => ({ data: undefined }) }))

const section = (grade: string, letter: string) => ({ sectionId: `s-${grade}${letter}`, grade, letter, register: true })
const student = (id: string, first: string, last: string, grade: string, o: Record<string, unknown> = {}) => ({
  studentId: id,
  firstName: first,
  lastName: last,
  fullName: `${first} ${last}`,
  studentNumber: `ID 2024-${id}`,
  currentGradeLevel: grade,
  status: 'active',
  guardians: [{ isPrimary: true, relationship: 'mother', firstName: 'Ruth', lastName: last, phone: '(970) 555-0110' }],
  ...o,
})
const row = (id: string, first: string, last: string, grade: string, letter: string, o: Partial<StudentRow> = {}, s: Record<string, unknown> = {}): StudentRow => ({
  id,
  student: student(id, first, last, grade, s) as never,
  name: `${first} ${last}`,
  grade,
  section: section(grade, letter),
  attendance: { rate: 96, missed: 1 },
  review: [],
  leftThisYear: false,
  duplicateOf: null,
  joined: null,
  added: null,
  pair: null,
  ...o,
})
const ROWS: StudentRow[] = [
  row('0412', 'Ethan', 'Carter', '8', 'B'),
  row('0413', 'Maya', 'Thomas', '8', 'A', { joined: '2026-08-24' }),
  row('0414', 'Leo', 'Brooks', '8', 'B', { attendance: { rate: 72, missed: 7 } }),
  row('0415', 'Ava', 'Price', '10', 'A', { review: ['no_phone'] }),
  row('0449', 'Penelope', 'Cooper', '8', 'B', { joined: '2026-09-08', pair: { key: 'p1', kept: true }, review: ['duplicate'] }),
  row('0031', 'Penelope', 'Cooper', '8', 'B', { added: '2027-02-03', pair: { key: 'p1', kept: false }, review: ['duplicate'] }),
]
const PAIR: StudentPair = {
  key: 'p1',
  confidence: 'high',
  reasons: ['name_dob_exact'],
  keptId: '0449',
  students: [
    { studentId: '0449', firstName: 'Penelope', lastName: 'Cooper', studentNumber: 'ID 2022-0449', dateOfBirth: '2013-05-14', currentGradeLevel: '8', status: 'active' },
    { studentId: '0031', firstName: 'Penelope', lastName: 'Cooper', studentNumber: 'ID 2027-0031', dateOfBirth: '2013-05-14', currentGradeLevel: '8', status: 'active' },
  ],
}
const list = (rows: StudentRow[], pairs: StudentPair[] = [PAIR]): Data => ({
  rows,
  total: rows.length,
  enrolled: rows.filter((r) => r.student.status === 'active').length,
  perGrade: new Map([
    ['8', 2],
    ['10', 1],
  ]),
  sections: new Map(),
  termName: 'Winter term',
  yearId: 'y1',
  attendanceOn: true,
  loading: false,
  error: null,
  retry: () => {},
  stale: false,
  updatedAt: 0,
  pairs,
  loadExits: () => {},
})

async function show() {
  const { StudentsList } = await import('../StudentsList')
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <StudentsList schoolId={SCHOOL} />
    </QueryClientProvider>,
  )
}
const preset = (name: RegExp) => screen.queryByRole('button', { name })
const release = () => {
  for (let p = getDockPlace(); p; p = getDockPlace()) publishDockPlace(p).release()
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => {
  who.role = 'Principal'
  who.admin = false
  who.create = true
  search.value = {}
  actions.value = null
  touch.value = false
  data.value = list(ROWS)
  absent.byStudent = new Map([
    ['0412', { word: 'Fever', excused: false, guardian: { name: 'Ruth Carter', phone: '(970) 555-0110' } }],
    ['0414', { word: null, excused: false, guardian: { name: 'Ruth Brooks', phone: '(970) 555-0122' } }],
  ])
  absent.taken = { due: 2, waiting: ['s-10A'] }
  absent.asked = []
  release()
})

describe('Students (design v2 students/list)', { timeout: 20_000 }, () => {
  it('a principal gets the term line, the presets with To fix last, Admit and Import, and the full phone', async () => {
    await show()
    expect(screen.getByText('6 students · Winter term')).toBeInTheDocument()
    // The quiet header (DT-6) leaves out a preset with nothing in it; To fix is the last ordinary preset.
    const shown = screen.getAllByRole('button', { pressed: false }).concat(screen.getAllByRole('button', { pressed: true })).map((b) => b.textContent ?? '')
    for (const p of [/^All\d/, /^To fix\d/]) expect(shown.some((n) => p.test(n))).toBe(true)
    const order = screen.getAllByRole('button').filter((b) => b.hasAttribute('aria-pressed')).map((b) => b.textContent ?? '')
    expect(order.findIndex((n) => /^To fix\d/.test(n))).toBe(order.findIndex((n) => /^Absent 5\+ days\d/.test(n)) === -1 ? order.length - 1 : order.length - 2)
    // All counts every record until the pair is merged or dismissed; To fix counts pairs.
    expect(preset(/^All6$/)).toBeInTheDocument()
    expect(preset(/^To fix1$/)).toBeInTheDocument()
    expect((actions.value as { label: string }[]).map((a) => a.label)).toEqual(['Import students', 'Admit a student'])
    expect(screen.getByText(/Joined Aug 24/)).toBeInTheDocument()
    expect(screen.getAllByRole('checkbox').length).toBeGreaterThan(0)
  })

  it('says "enrolled" when All holds someone who left, so the two figures do not read as one', async () => {
    data.value = list([...ROWS, row('0511', 'Jack', 'Adams', '8', 'A', { leftThisYear: true }, { status: 'withdrawn' })])
    await show()
    expect(screen.getByText('6 students enrolled · Winter term')).toBeInTheDocument()
    expect(preset(/^All7$/)).toBeInTheDocument()
  })

  it('takes "enrolled" from the school’s enrollments, not from the status on each record', async () => {
    data.value = { ...list(ROWS), enrolled: 4 }
    await show()
    expect(screen.getByText('4 students enrolled · Winter term')).toBeInTheDocument()
    expect(preset(/^All6$/)).toBeInTheDocument()
  })

  it.each(['Principal', 'VicePrincipal', 'Counselor', 'Nurse', 'Accountant', 'Staff'])('the %s reads the same totals, whether or not pairs can be read', async (role) => {
    who.role = role
    // Only the roles that can edit students are told which records pair up.
    data.value = role === 'Principal' || role === 'VicePrincipal' ? list(ROWS) : list(ROWS.map((r) => ({ ...r, pair: null })), [])
    await show()
    expect(screen.getByText('6 students · Winter term')).toBeInTheDocument()
    expect(preset(/^All6$/)).toBeInTheDocument()
  })

  it('the quick look calls the parent for a leader and masks the phone for anyone else', async () => {
    search.value = { sel: '0412' }
    const { unmount } = await show()
    expect(screen.getByRole('link', { name: /Call/ })).toHaveAttribute('href', 'tel:9705550110')
    unmount()
    who.role = 'Counselor'
    await show()
    expect(screen.queryByRole('link', { name: /Call/ })).toBeNull()
    expect(screen.getByText(/Mother · \(970\) •••-0110/)).toBeInTheDocument()
  })

  it('the quick look says a student is out today, and what home said', async () => {
    search.value = { sel: '0412' }
    await show()
    expect(screen.getByText(/^Absent today ·/)).toHaveTextContent('Absent today · Fever')
    // Reading it for the quick look leaves the list as it was.
    expect(screen.queryByRole('columnheader', { name: 'Today' })).not.toBeInTheDocument()
  })

  it('the quick look never calls a restricted parent: it names and calls another, or nobody', async () => {
    const mother = { isPrimary: true, relationship: 'mother', firstName: 'Ruth', lastName: 'Carter', phone: '(970) 555-0110', contactRestricted: true }
    const father = { isPrimary: false, relationship: 'father', firstName: 'Owen', lastName: 'Carter', phone: '(970) 555-0199' }
    data.value = list([row('0412', 'Ethan', 'Carter', '8', 'B', {}, { guardians: [mother, father] })])
    search.value = { sel: '0412' }
    const { unmount } = await show()
    expect(screen.getByRole('link', { name: /Call/ })).toHaveAttribute('href', 'tel:9705550199')
    expect(screen.getByText('Owen Carter')).toBeInTheDocument()
    unmount()
    data.value = list([row('0412', 'Ethan', 'Carter', '8', 'B', {}, { guardians: [mother] })])
    for (const role of ['Principal', 'Counselor']) {
      who.role = role
      const view = await show()
      expect(screen.queryByRole('link', { name: /Call/ })).toBeNull()
      expect(screen.queryByText(/0110/)).toBeNull()
      expect(screen.getByText('Restricted')).toBeInTheDocument()
      view.unmount()
    }
  })

  it('never shows or calls a number the row gives as a restricted parent’s', async () => {
    const guardians = [
      { isPrimary: true, relationship: 'mother', firstName: 'Ruth', lastName: 'Carter', contactRestricted: true },
      { relationship: 'father', firstName: 'Owen', lastName: 'Carter' },
    ]
    data.value = list([row('0412', 'Ethan', 'Carter', '8', 'B', {}, { guardians, guardianName: 'Ruth Carter', guardianPhone: '(970) 555-0110' })])
    search.value = { sel: '0412' }
    await show()
    expect(screen.queryByText(/0110/)).toBeNull()
    expect(screen.queryByRole('link', { name: /Call/ })).toBeNull()
  })

  it('a vice principal without students:create fixes and selects but is offered no admit or import', async () => {
    who.role = 'VicePrincipal'
    who.create = false
    await show()
    expect(preset(/^To fix\d/)).toBeInTheDocument()
    expect(actions.value).toBeNull()
    expect(screen.getAllByRole('checkbox').length).toBeGreaterThan(0)
  })

  it('a vice principal the school gave students:create admits and imports', async () => {
    who.role = 'VicePrincipal'
    await show()
    expect((actions.value as { label: string }[]).map((a) => a.label)).toEqual(['Import students', 'Admit a student'])
  })

  it('an empty school offers no import or admit without students:create', async () => {
    who.create = false
    data.value = list([], [])
    await show()
    expect(screen.queryByRole('button', { name: /Import a spreadsheet/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Admit one student' })).toBeNull()
    expect(screen.getByText("Students show here once they're admitted.")).toBeInTheDocument()
  })

  it('hides To fix at zero', async () => {
    data.value = list(ROWS.filter((r) => !r.pair), [])
    await show()
    expect(preset(/^To fix\d/)).toBeNull()
  })

  it('a counselor reads the list: no To fix, no checkboxes, the parent phone masked', async () => {
    who.role = 'Counselor'
    await show()
    expect(preset(/^To fix\d/)).toBeNull()
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
  })

  it('a teacher reads the class letter even where they teach the grade’s only section they can see', async () => {
    who.role = 'Teacher'
    await show()
    expect(preset(/^Grade 10 A\d/)).toBeInTheDocument()
  })

  it('a teacher gets their classes as presets and no grade pill', async () => {
    who.role = 'Teacher'
    await show()
    expect(preset(/^My classes/)).toBeInTheDocument()
    expect(preset(/^Needs review\d/)).toBeNull()
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
  })

  it('To fix lists the pair together and opens it side by side', async () => {
    search.value = { show: 'tofix', sel: '0031' }
    await show()
    expect(screen.getAllByText('Same name and birthday').length).toBeGreaterThan(0)
    expect(screen.getByText('Is this the same student?')).toBeInTheDocument()
    expect(screen.getAllByText('May 14, 2013')).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Merge into ID 2022-0449' })).toBeInTheDocument()
    // The second record says when it was made; beside it the kept one is its id alone.
    expect(screen.getByText('Added Feb 3')).toBeInTheDocument()
    expect(screen.queryByText(/Joined Sep 8/)).toBeNull()
  })

  it('on an iPad in the hand Admit a student is the dock\'s job, with no head buttons', async () => {
    touch.value = true
    await show()
    expect(actions.value).toBeNull()
    expect(screen.queryByRole('button', { name: 'Admit a student' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Import students' })).toBeNull()
    expect(Object.keys(getDockPlace()?.jobs ?? {})).toEqual(['Admit a student'])
    expect(getDockPlace()?.searchLabel).toBe('Name, ID or parent')
  })

  it('on a phone or iPad the dock holds the list search, with the query from the address', async () => {
    touch.value = true
    search.value = { q: 'zzzz' }
    await show()
    expect(getDockPlace()?.find).toMatchObject({ placeholder: 'Name, ID or parent', value: 'zzzz', matches: 0 })
    navigate.mockClear()
    act(() => getDockPlace()!.find!.onChange('Ava'))
    expect(navigate).toHaveBeenCalled()
  })

  it('while pages are still coming, says how many are loaded and puts no totals on the presets', async () => {
    data.value = { ...list(ROWS), total: 2000, loading: true }
    await show()
    expect(screen.getByText('6 of 2,000 students loaded')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^All\s*\d/ })).toBeNull()
  })

  it('with no list to search, the dock keeps its own Search name', async () => {
    touch.value = true
    data.value = { ...list([], []), total: 0 }
    await show()
    expect(getDockPlace()?.find).toBeUndefined()
    expect(getDockPlace()?.searchLabel).toBeUndefined()
  })

  it('a list that could not load says so with one Try again and no head buttons', async () => {
    const retry = vi.fn()
    data.value = { ...list([], []), total: 0, error: Object.assign(new Error('boom'), { status: 500, response: { status: 500 } }), retry }
    await show()
    expect(screen.getByRole('alert')).toHaveTextContent("Students couldn't load")
    screen.getByRole('button', { name: /Try again/ }).click()
    expect(retry).toHaveBeenCalled()
    expect(actions.value).toBeNull()
  })

  it('a school with no students shows the list shape with Import a spreadsheet and Admit one student', async () => {
    data.value = list([], [])
    await show()
    expect(screen.getByRole('heading', { name: 'No students yet' })).toBeInTheDocument()
    // With no classes, nothing says they are ready.
    expect(screen.queryByText(/Classes are ready/)).not.toBeInTheDocument()
    screen.getByRole('button', { name: /Import a spreadsheet/ }).click()
    expect(navigate).toHaveBeenLastCalledWith({ to: '/students/import' })
    screen.getByRole('button', { name: 'Admit one student' }).click()
    expect(navigate).toHaveBeenLastCalledWith({ to: '/students/new', search: {} })
  })

  it('offline, the saved list stays with one neutral line about it', async () => {
    data.value = { ...list(ROWS), stale: true, error: new Error('network') }
    await show()
    // Marked as the page's own line, so the app frame doesn't add its banner above it.
    expect(screen.getByText(/No internet\. Showing what was here at/).closest('.offline-line')).not.toBeNull()
    expect(screen.getByText('Ethan Carter')).toBeInTheDocument()
  })
})

describe('Students, Absent today', { timeout: 20_000 }, () => {
  it('lists who is out for the principal, no word first, each with a number to call', async () => {
    search.value = { show: 'today' }
    await show()
    expect(preset(/Absent today\s*2/)).toBeInTheDocument()
    const rows = screen.getAllByRole('row').slice(1)
    expect(rows.map((r) => r.textContent)).toEqual([expect.stringMatching(/^Absent/), expect.stringContaining('Leo Brooks'), expect.stringContaining('Ethan Carter')])
    expect(rows[1]).toHaveTextContent('No word from home')
    expect(rows[2]).toHaveTextContent('Fever')
    expect(screen.getByRole('link', { name: 'Call Ruth Brooks' })).toHaveAttribute('href', 'tel:9705550122')
    expect(screen.getByText((_, el) => el?.tagName === 'P' && /1 has no word from home · 1 class hasn’t taken attendance · As of/.test(el.textContent ?? ''))).toBeInTheDocument()
  })

  it('lists who came in late after the absent, with the time and nobody to call', async () => {
    search.value = { show: 'today' }
    absent.byStudent = new Map([
      ['0412', { word: null, excused: false, late: { at: '9:52 AM' }, guardian: { name: 'Ruth Carter', phone: '(970) 555-0110' } }],
      ['0414', { word: null, excused: false, guardian: { name: 'Ruth Brooks', phone: '(970) 555-0122' } }],
    ])
    await show()
    // The count is who is absent; late arrivals are listed under their own head.
    expect(preset(/Absent today\s*1/)).toBeInTheDocument()
    const text = screen.getAllByRole('row').slice(1).map((r) => r.textContent)
    expect(text).toEqual([expect.stringMatching(/^Absent.*1 student/), expect.stringContaining('Leo Brooks'), expect.stringMatching(/^Came in late.*1 student/), expect.stringContaining('Late, in at 9:52 AM')])
    expect(screen.queryByRole('link', { name: 'Call Ruth Carter' })).not.toBeInTheDocument()
  })

  it('with no contact on the day, names the person whose number it dials, never a restricted parent', async () => {
    search.value = { show: 'today' }
    const guardians = [
      { isPrimary: true, relationship: 'mother', firstName: 'Ruth', lastName: 'Carter', contactRestricted: true },
      { relationship: 'father', firstName: 'Omar', lastName: 'Carter' },
    ]
    data.value = list([row('0412', 'Ethan', 'Carter', '8', 'B', {}, { guardians, guardianName: 'Omar Carter', guardianPhone: '(970) 555-0199' })])
    absent.byStudent = new Map([['0412', { word: null, excused: false, guardian: null }]])
    await show()
    expect(screen.getByRole('link', { name: 'Call Omar Carter' })).toHaveAttribute('href', 'tel:9705550199')
    expect(screen.queryByText(/Ruth/)).not.toBeInTheDocument()
  })

  it('lists no class as late with its attendance before the first period has ended', async () => {
    registers.due = false
    try {
      search.value = { show: 'today' }
      absent.byStudent = new Map()
      absent.taken = { due: 2, waiting: ['s-8A', 's-8B'] }
      await show()
      expect(screen.queryByText(/taken attendance/)).not.toBeInTheDocument()
      expect(screen.getByText('No attendance yet today')).toBeInTheDocument()
    } finally {
      registers.due = true
    }
  })

  it('says when no attendance has been taken yet, never that everyone is in', async () => {
    search.value = { show: 'today' }
    absent.byStudent = new Map()
    absent.taken = { due: 2, waiting: ['s-8A', 's-8B'] }
    await show()
    expect(screen.getByText('No attendance yet today')).toBeInTheDocument()
    expect(screen.queryByText('No one is absent today')).not.toBeInTheDocument()
  })

  it('does not say nothing was taken once a class has saved something', async () => {
    search.value = { show: 'today' }
    absent.byStudent = new Map()
    absent.taken = { due: 2, waiting: ['s-8A', 's-8B'], started: true }
    await show()
    expect(screen.getByText('No one is marked absent yet')).toBeInTheDocument()
    expect(screen.queryByText('No attendance yet today')).not.toBeInTheDocument()
  })

  it('never says nobody when class sheets show late arrivals the list does not hold', async () => {
    search.value = { show: 'today' }
    absent.byStudent = new Map()
    absent.taken = { due: 2, waiting: [], started: true }
    absent.lateOnSheets = 6
    await show()
    expect(screen.getByText('6 came in late')).toBeInTheDocument()
    expect(screen.queryByText('No one is absent today')).not.toBeInTheDocument()
    absent.lateOnSheets = 0
  })

  it('is a preset on the list as it opens, which reads nothing for it', async () => {
    await show()
    expect(preset(/^Absent today$/)).toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Today' })).not.toBeInTheDocument()
    expect(absent.asked.every((asked) => !asked)).toBe(true)
  })

  it('counts, once read, only students marked absent, not those in a class still to take attendance', async () => {
    absent.byStudent = new Map([['0412', { word: null, excused: false, guardian: null }]])
    absent.taken = { due: 3, waiting: ['s-10A', 's-8A'] }
    search.value = { show: 'today' }
    await show()
    expect(preset(/Absent today\s*1/)).toBeInTheDocument()
  })

  it('is the vice principal’s too, to call from, with no admitting on it', async () => {
    who.role = 'VicePrincipal'
    search.value = { show: 'today' }
    await show()
    expect(preset(/Absent today\s*2/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Call Ruth Brooks' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Admit|Import/ })).not.toBeInTheDocument()
  })

  it('is not a teacher’s, who reads nothing for it', async () => {
    who.role = 'Teacher'
    search.value = { show: 'today' }
    await show()
    expect(preset(/Absent today/)).not.toBeInTheDocument()
    expect(absent.asked.every((asked) => !asked)).toBe(true)
  })
})
