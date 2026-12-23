/// <reference types="@testing-library/jest-dom/vitest" />
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { TaskCommit, TaskStep, TaskPreview, TaskChecks } from '..'

describe('TaskCommit', () => {
  it('names its outcome, keeps the quiet choice plain, and commits once', () => {
    const onCommit = vi.fn()
    render(
      <TaskCommit
        outcome="34 invoices · $164,970 in total"
        wayOut={{ label: 'Cancel', onPress: vi.fn() }}
        quiet={{ label: 'Keep as draft', shortLabel: 'Draft', onPress: vi.fn() }}
        commit={{ label: 'Issue 34 invoices', onPress: onCommit }}
      />,
    )
    expect(screen.getByText('34 invoices · $164,970 in total')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Issue 34 invoices' }))
    expect(onCommit).toHaveBeenCalledTimes(1)
  })

  it('says why the commit is held, and ties the reason to the button', () => {
    render(<TaskCommit blocked="Issuing needs a connection." commit={{ label: 'Issue when back online', onPress: vi.fn(), enabled: false }} />)
    const button = screen.getByRole('button', { name: 'Issue when back online' })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-describedby', 'task-commit-blocked')
    expect(screen.getByText('Issuing needs a connection.')).toHaveAttribute('id', 'task-commit-blocked')
  })

  it('shows Done alone once the task is finished', () => {
    render(<TaskCommit finished outcome="ignored" wayOut={{ label: 'Cancel', onPress: vi.fn() }} commit={{ label: 'Done', onPress: vi.fn() }} />)
    expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument()
    expect(screen.queryByText('ignored')).not.toBeInTheDocument()
  })
})

describe('TaskStep', () => {
  it('numbers an open step and ticks a done one, with its value at the end', () => {
    const { rerender } = render(<TaskStep id="fees" n={3} title="Fees" value="4,500 to 7,350 each">x</TaskStep>)
    expect(screen.getByRole('heading', { level: 3, name: 'Fees' })).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
    expect(screen.getByText('4,500 to 7,350 each')).toBeInTheDocument()
    rerender(<TaskStep id="fees" n={3} done title="Fees">x</TaskStep>)
    expect(screen.queryByText('3')).not.toBeInTheDocument()
  })
})

describe('TaskPreview', () => {
  it('pages through what each person receives', () => {
    const onNext = vi.fn()
    const onPrevious = vi.fn()
    render(
      <TaskPreview label="What Sarah Carter receives" pager={{ label: '1 of 34 · Ethan Carter', previousLabel: 'Previous family', nextLabel: 'Next family', onNext, onPrevious }}>
        <p>paper</p>
      </TaskPreview>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Next family' }))
    fireEvent.click(screen.getByRole('button', { name: 'Previous family' }))
    expect(onNext).toHaveBeenCalledTimes(1)
    expect(onPrevious).toHaveBeenCalledTimes(1)
    expect(screen.getByText('1 of 34 · Ethan Carter')).toBeInTheDocument()
  })
})

describe('TaskChecks', () => {
  it('lists each check under its heading', () => {
    render(<TaskChecks title="Before it goes out" checks={[{ id: 'a', title: '3 boarders', detail: 'The residence fee is on their invoices.' }]} />)
    expect(screen.getByRole('heading', { level: 3, name: 'Before it goes out' })).toBeInTheDocument()
    expect(screen.getByText('3 boarders')).toBeInTheDocument()
  })
})
