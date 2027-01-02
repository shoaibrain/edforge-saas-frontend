import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { ClassPageHead } from '../ClassPageHead'

const state = vi.hoisted(() => ({ handheld: false, navigate: vi.fn(), dock: vi.fn(), sheets: [] as unknown[] }))

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => state.navigate }))
vi.mock('@edforge/abac', () => ({ useAcadFlag: () => true, usePermission: () => true, useIsSchoolLead: () => false, useIsTenantAdmin: () => false }))
vi.mock('@edforge/config/dock-place', () => ({ useDockPlace: state.dock }))
vi.mock('@edforge/ui', async (load) => ({ ...(await load<object>()), useShellTaskBarShown: () => state.handheld, useIsPhone: () => state.handheld, PageSchoolLine: () => null }))
vi.mock('../../../school/classes/useScoresDue', async (load) => ({ ...(await load<object>()), useScoring: () => state.sheets }))
vi.mock('../../classroom-page/useClassroomGlance', () => ({ useClassroomGlance: () => ({}) }))
vi.mock('../../classroom-page/useEnterMarks', () => ({ useEnterMarks: () => vi.fn() }))
vi.mock('../useClassGroup', () => ({ useClassGroup: () => ({ name: 'Grade 8 B', ids: ['home', 'math'] }) }))
vi.mock('../usePostKinds', () => ({ usePostKinds: () => ['homework'] }))

const section = { sectionId: 'home', academicYearId: 'y', currentEnrollment: 17 } as SectionResponseDto
const due = { examId: 'e1', examName: 'Unit test', items: [{ examCourseId: 'p1', sectionId: 'math', state: 'entering', allowed: ['edit'], progress: { students: 17, notTaking: 0, entered: 3 } }] }
const head = () => render(<ClassPageHead section={section} schoolId="sch" closed={false} markable onTakeAttendance={vi.fn()} onPost={vi.fn()} />)
const dock = () => state.dock.mock.lastCall![0]

beforeEach(() => {
  vi.clearAllMocks()
  state.handheld = false
  state.sheets = []
})

describe('a teacher on the class page', () => {
  it('opens the sheet that is due from the button at the top on a computer', () => {
    state.sheets = [due]
    head()
    fireEvent.click(screen.getByRole('button', { name: /enterScores|Enter scores/ }))
    expect(state.navigate).toHaveBeenCalledWith({ to: '/classrooms/$sectionId/marks', params: { sectionId: 'math' }, search: { exam: 'e1' } })
  })

  it('has Take attendance in the dock until scores are due, then Enter scores', () => {
    state.handheld = true
    head()
    expect(Object.keys(dock().jobs)).toEqual(['Take attendance', 'New post'])
    state.sheets = [due]
    head()
    expect(dock()).toMatchObject({ state: 'scores-due' })
    expect(Object.keys(dock().jobs)).toEqual(['Enter scores'])
  })
})
