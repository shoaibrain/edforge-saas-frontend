/** Only the posts failed: what is beside them stays usable. The class's own failure is the route's. */
import { render, screen, fireEvent } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ClassroomStreamView } from '../ClassroomStreamView'

const retry = vi.fn()
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('@tanstack/react-query', async (orig) => ({ ...(await orig<object>()), useQuery: () => ({}) }))
vi.mock('@edforge/api-client/features', () => ({ useFeature: () => false }))
vi.mock('../useClassFeed', () => ({ useClassFeed: () => ({ state: 'failed', posts: [], partial: false, hasMore: false, loadingMore: false, loadMore: vi.fn(), refetch: retry }) }))
vi.mock('../ClassStudents', () => ({ ClassStudents: () => <p>students of the class</p> }))
vi.mock('../ClassTeachers', () => ({ ClassTeachers: () => <p>teachers of the class</p> }))
vi.mock('../ClassComingUp', () => ({ ClassComingUp: () => null }))
vi.mock('../FirstDay', () => ({ FirstDay: () => null }))
vi.mock('../usePostKinds', () => ({ usePostKinds: () => [] }))
vi.mock('../useScoreCards', () => ({ useStaffScoreCards: () => ({ extras: [], failed: false, retry: vi.fn() }) }))
vi.mock('../useClassGroup', () => ({ useClassGroup: () => ({ classes: { error: false, loading: false, retry: vi.fn() }, ids: ['sec-1'], rows: [], name: 'Grade 8 B', shortName: '8 B' }) }))
vi.mock('../useClassTimetable', () => ({ useClassTimetable: () => ({ periods: [], timeZone: 'UTC' }) }))
vi.mock('../useTodayRegister', () => ({ useTodayRegister: () => [] }))

describe('the class page when only its posts could not be read', () => {
  it('keeps the students and teachers, and offers to try the posts again', () => {
    render(<ClassroomStreamView section={{ sectionId: 'sec-1' } as never} schoolId="sch" closed={false} />)
    expect(screen.getAllByText('students of the class').length).toBeGreaterThan(0)
    expect(screen.getAllByText('teachers of the class').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button'))
    expect(retry).toHaveBeenCalled()
  })
})
