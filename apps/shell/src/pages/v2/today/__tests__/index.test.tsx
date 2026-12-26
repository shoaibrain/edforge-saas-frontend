import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ role: 'parent' as string }))

vi.mock('../../../../config/nav-v2', () => ({ v2Role: () => state.role, placeHref: () => null }))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (pick: (s: unknown) => unknown) => pick({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../../stores/auth.store', () => ({ useAuthStore: (pick: (s: unknown) => unknown) => pick({ user: {} }) }))
vi.mock('../AccountantPage', () => ({ AccountantPage: () => <p>accountant</p> }))
vi.mock('../LeaderPage', () => ({ LeaderPage: () => <p>leader</p> }))
vi.mock('../NewSchoolToday', () => ({ NewSchoolToday: ({ children }: { children: ReactNode }) => children }))
vi.mock('../ParentPage', () => ({ ParentPage: () => <p>parent</p> }))
vi.mock('../StudentPage', () => ({ StudentPage: () => <p>student</p> }))
vi.mock('../TeacherPage', () => ({ TeacherPage: () => <p>teacher</p> }))
vi.mock('../TeacherCountdown', () => ({ TeacherCountdown: ({ children }: { children: ReactNode }) => children }))

import TodayV2 from '..'

describe('TodayV2', () => {
  beforeEach(() => { state.role = 'parent' })

  it.each([
    ['admin', 'shell-today-today'],
    ['principal', 'shell-today-today'],
    ['teacher', 'shell-today-today'],
    ['parent', 'shell-today-today'],
    ['student', 'shell-today-student'],
    ['accountant', 'shell-today-today'],
  ])('names the screen it draws for %s', (role, unit) => {
    state.role = role
    const { container } = render(<TodayV2 />)
    expect(container.firstElementChild?.getAttribute('data-unit')).toBe(unit)
  })
})
