import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as Hooks from '@edforge/api-client/hooks'
import { FormCompose } from '../FormCompose'

const state = vi.hoisted(() => ({ role: 'admin', search: '', form: {} as Record<string, unknown> }))

vi.mock('@edforge/api-client/hooks', async (orig) => ({
  ...(await orig<typeof Hooks>()),
  useForm: () => ({ refetch: vi.fn(), ...state.form }),
  useFormUnanswered: () => ({ state: 'loading', rows: [] }),
  useFormAnswers: () => ({ state: 'loading', rows: [] }),
  useSectionsSummary: () => ({ state: 'ready', data: { items: [] } }),
  useCreateForm: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateForm: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))
vi.mock('@tanstack/react-query', async (orig) => ({ ...(await orig<object>()), useQuery: () => ({ data: { name: 'Alder Ridge School' } }) }))
vi.mock('@tanstack/react-router', async (orig) => ({
  ...(await orig<object>()),
  useNavigate: () => vi.fn(),
  useRouterState: ({ select }: { select: (s: object) => unknown }) => select({ location: { searchStr: state.search } }),
}))
vi.mock('@edforge/api-client/features', () => ({ useFeatureSwitches: () => ({ status: 'ready', isOn: () => true }) }))
vi.mock('@/components/scheduling/useSchoolGradeChips', () => ({ useSchoolGradeChips: () => ({ grades: [] }) }))
vi.mock('../../../../../hooks/useSchoolChoices', () => ({ useSchoolChoices: () => ({ activeSchool: { name: 'Alder Ridge School' } }) }))
vi.mock('@/lib/shell-context', () => ({ useSettings: () => ({ timezone: 'America/Denver' }) }))
vi.mock('@/stores/app.store', () => ({ useAppStore: (pick: (s: object) => unknown) => pick({ activeSchoolId: 'sc' }) }))
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (pick: (s: object) => unknown) => pick({ user: {} }) }))
vi.mock('@/config/nav-v2', () => ({ v2Role: () => state.role, placeHref: () => null }))

beforeEach(() => {
  cleanup()
  Object.assign(state, { role: 'admin', search: '', form: {} })
})

describe('making a family form', () => {
  it('is closed to a teacher', () => {
    state.role = 'teacher'
    render(<FormCompose />)
    expect(screen.queryByLabelText('Title')).toBeNull()
  })

  it('never offers a blank form in place of one that could not be read', () => {
    state.search = '?form=f'
    state.form = { state: 'failed' }
    render(<FormCompose />)
    expect(screen.getByText("Couldn't load the form")).toBeTruthy()
    expect(screen.queryByLabelText('Title')).toBeNull()
  })

  it('keeps what was typed when the form is read again', () => {
    state.search = '?form=f'
    const data = { formId: 'f', title: 'Trip', dueDate: '2099-01-01', questions: [], requiresSignature: true, status: 'draft', version: 1 }
    state.form = { state: 'ready', data }
    const view = render(<FormCompose />)
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Museum trip' } })
    state.form = { state: 'ready', data: { ...data, title: 'Older words' } }
    view.rerender(<FormCompose />)
    expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('Museum trip')
  })
})
