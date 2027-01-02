import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { InlinePost } from '../InlinePost'

const state = vi.hoisted(() => ({ homework: vi.fn(), notice: vi.fn(), admin: false }))

vi.mock('@edforge/abac', () => ({ useIsTenantAdmin: () => state.admin }))
vi.mock('@edforge/api-client/hooks', () => ({ useCreateNotice: () => ({ mutateAsync: state.notice }) }))
vi.mock('../../../../services/academics.service', () => ({ createClassworkItem: state.homework }))
vi.mock('../../../../hooks/useSchoolDays', () => ({ useSchoolDays: () => ({ days: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'] }) }))

const section = { sectionId: 'home', courseName: 'Math', currentEnrollment: 17 } as SectionResponseDto
const group = {
  rows: [
    { id: 'home', subject: 'Math', teacher: 'A', students: 17 },
    { id: 'sci', subject: 'Science', teacher: 'B', students: 16 },
  ],
} as never
const onClose = vi.fn()

function open(asked?: string, online = true) {
  const client = new QueryClient()
  const box = (opened?: { kind?: string }) => (
    <QueryClientProvider client={client}>
      <InlinePost section={section} schoolId="sch" group={group} kinds={['homework', 'notice']} opened={opened} online={online} onClose={onClose} />
    </QueryClientProvider>
  )
  const view = render(box({ kind: asked }))
  return { shut: () => view.rerender(box()), reopen: (kind?: string) => view.rerender(box({ kind })) }
}
const write = (text: string) => fireEvent.change(screen.getByRole('textbox'), { target: { value: text } })
const post = () => screen.getByRole('button', { name: /classroom\.post\.(send|retry)|^post$|try again/i })

beforeEach(() => {
  vi.clearAllMocks()
  state.admin = false
})

describe('the composer in the stream', () => {
  it('sets homework on this classroom with a due day', async () => {
    open()
    expect(post()).toBeDisabled()
    write('Read pages 112 to 115.')
    fireEvent.click(post())
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(state.homework).toHaveBeenCalledWith(expect.objectContaining({ sectionId: 'home', type: 'assignment', status: 'published', dueDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) }))
  })

  it('sends a notice to the families of the class', async () => {
    open('notice')
    write('Bring a water bottle.')
    fireEvent.click(post())
    await waitFor(() => expect(state.notice).toHaveBeenCalledWith(expect.objectContaining({ audience: 'families', sectionIds: ['home'], publish: true })))
    expect(state.homework).not.toHaveBeenCalled()
  })

  it('keeps the words when the server does not take them', async () => {
    state.homework.mockRejectedValueOnce(new Error('no'))
    open()
    write('Read.')
    fireEvent.click(post())
    await screen.findByRole('alert')
    expect(screen.getByRole('textbox')).toHaveValue('Read.')
    expect(onClose).not.toHaveBeenCalled()
  })

  it('cannot post offline', () => {
    open(undefined, false)
    write('Read.')
    expect(post()).toBeDisabled()
  })

  const tick = () => new Promise((ok) => setTimeout(ok, 5))

  it('closes on a tap outside while nothing is written, and not on one inside', async () => {
    open()
    await tick()
    fireEvent.click(screen.getByRole('textbox'))
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.click(document.body)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('stays on a tap outside once something is written', async () => {
    open()
    write('Read.')
    await tick()
    fireEvent.click(document.body)
    expect(onClose).not.toHaveBeenCalled()
  })

  it('closes from the round button and from Escape, and keeps what was typed', () => {
    const box = open()
    write('Read.')
    fireEvent.click(screen.getByRole('button', { name: /close/i }))
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(2)
    box.shut()
    expect(screen.queryByRole('textbox')).toBeNull()
    box.reopen()
    expect(screen.getByRole('textbox')).toHaveValue('Read.')
  })
})
