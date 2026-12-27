import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { PreviewApply, type PreviewApplyProps } from '../PreviewApply'

const LINES = [
  { id: 'login', tone: 'red' as const, label: 'Sign-in is turned off' },
  { id: 'parent', tone: 'teal' as const, label: 'Keeps Parent access', detail: 'It is not part of the job.' },
]

function setup(props: Partial<PreviewApplyProps> = {}) {
  const apply = vi.fn()
  const schedule = vi.fn()
  const back = vi.fn()
  const retry = vi.fn()
  const base: PreviewApplyProps = {
    title: 'What happens',
    summary: 'Active → Resigned',
    state: 'ready',
    loadingLabel: 'Working out what changes…',
    failed: { message: 'Could not work out what changes.', retryLabel: 'Try again', onRetry: retry },
    lines: LINES,
    empty: 'Only the status changes.',
    back: { label: 'Back', onClick: back },
    secondary: { label: 'Schedule', onClick: schedule },
    primary: { label: 'Apply now', onClick: apply },
    ...props,
  }
  const view = render(<PreviewApply {...base} />)
  return { apply, schedule, back, retry, base, ...view }
}

const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement
const region = () => screen.getByRole('region', { name: 'What happens' })

describe('PreviewApply', () => {
  it('while loading: reads out the wait, keeps the shape, and holds every action but Back', () => {
    setup({ state: 'loading' })
    expect(region().getAttribute('aria-busy')).toBe('true')
    expect(screen.getByText('Working out what changes…')).toBeTruthy()
    expect(screen.queryByRole('list')).toBeNull()
    expect(button('Apply now').disabled).toBe(true)
    expect(button('Schedule').disabled).toBe(true)
    expect(button('Back').disabled).toBe(false)
  })

  it('when the plan failed: says so, retries, and holds the actions', () => {
    const { retry } = setup({ state: 'failed' })
    expect(screen.getByText('Could not work out what changes.')).toBeTruthy()
    fireEvent.click(button('Try again'))
    expect(retry).toHaveBeenCalled()
    expect(button('Apply now').disabled).toBe(true)
  })

  it('when ready: lists each line with its tone and detail, shows warnings, and runs either action', () => {
    const { apply, schedule, back } = setup({ warnings: ['Nothing changes until Monday.'] })
    expect(region().getAttribute('aria-busy')).toBe('false')
    expect(within(region()).getByText('Active → Resigned')).toBeTruthy()
    const items = within(screen.getByRole('list', { name: 'What happens' })).getAllByRole('listitem')
    expect(items.map((li) => li.getAttribute('data-tone'))).toEqual(['red', 'teal'])
    expect(items[1].textContent).toBe('Keeps Parent accessIt is not part of the job.')
    expect(screen.getByText('Nothing changes until Monday.')).toBeTruthy()
    fireEvent.click(button('Apply now'))
    fireEvent.click(button('Schedule'))
    fireEvent.click(button('Back'))
    expect(apply).toHaveBeenCalledTimes(1)
    expect(schedule).toHaveBeenCalledTimes(1)
    expect(back).toHaveBeenCalledTimes(1)
  })

  it('shows the empty line when the plan lists nothing', () => {
    setup({ lines: [] })
    expect(screen.getByText('Only the status changes.')).toBeTruthy()
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('a confirm box holds the primary action until ticked, and clears when a new plan loads', () => {
    const confirm = { label: 'I understand they lose access now.' }
    const { base, rerender } = setup({ confirm, primary: { label: 'Apply now', onClick: vi.fn(), danger: true } })
    expect(button('Apply now').disabled).toBe(true)
    fireEvent.click(screen.getByLabelText(confirm.label))
    expect(button('Apply now').disabled).toBe(false)

    rerender(<PreviewApply {...base} confirm={confirm} state="loading" />)
    rerender(<PreviewApply {...base} confirm={confirm} state="ready" />)
    expect((screen.getByLabelText(confirm.label) as HTMLInputElement).checked).toBe(false)
    expect(button('Apply now').disabled).toBe(true)
  })

  it('while the write runs, every action waits', () => {
    setup({ primary: { label: 'Apply now', onClick: vi.fn(), busy: true } })
    expect(button('Apply now').getAttribute('aria-busy')).toBe('true')
    expect(button('Schedule').disabled).toBe(true)
    expect(button('Back').disabled).toBe(true)
  })

  it('shows a refusal in its slot, and works outside a modal', () => {
    setup({ layout: 'section', refusal: <p role="alert">A change is already scheduled.</p> })
    expect(screen.getByRole('alert').textContent).toBe('A change is already scheduled.')
    expect(button('Apply now').disabled).toBe(false)
  })
})
