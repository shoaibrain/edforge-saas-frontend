// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import TimetablePage from '..'

const flags = vi.hoisted(() => ({ on: false }))
vi.mock('@edforge/abac', () => ({ useAcadFlag: () => flags.on }))
vi.mock('@edforge/config/dock-place', () => ({ useFramePage: () => {} }))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (pick: (s: { activeSchoolId: string }) => unknown) => pick({ activeSchoolId: 's' }) }))
vi.mock('../../../../stores/auth.store', () => ({ useAuthStore: () => ({}) }))
vi.mock('../../../../config/nav-v2', () => ({ v2Role: () => 'principal' }))
vi.mock('../cover/CoverTask', () => ({ CoverTask: () => <p>Cover sheet</p> }))
vi.mock('../school/WholeSchool', () => ({ WholeSchool: () => <p>Whole school</p> }))

describe('the cover sheet address', () => {
  afterEach(() => window.history.replaceState(null, '', '/'))
  const open = () => {
    window.history.replaceState(null, '', '/academics/timetable?view=cover&section=a&period=p')
    return render(<TimetablePage />)
  }

  it('opens the sheet only where Cover a class is switched on, and the timetable elsewhere', () => {
    const { unmount } = open()
    expect(screen.getByText('Whole school')).toBeInTheDocument()
    unmount()
    flags.on = true
    open()
    expect(screen.getByText('Cover sheet')).toBeInTheDocument()
  })
})
