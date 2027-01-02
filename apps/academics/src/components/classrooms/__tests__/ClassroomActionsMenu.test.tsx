/// <reference types="@testing-library/jest-dom" />
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ClassroomActionsMenu } from '../ClassroomActionsMenu'

function setup(over: Partial<Parameters<typeof ClassroomActionsMenu>[0]> = {}) {
  const props = { onEdit: vi.fn(), onRosterPdf: vi.fn(), onClose: vi.fn(), onDelete: vi.fn(), canDelete: true, ...over }
  render(<ClassroomActionsMenu {...props} />)
  return props
}

describe('ClassroomActionsMenu', () => {
  it('offers Edit, Roster PDF, Close and Delete, and no Deactivate', async () => {
    const user = userEvent.setup()
    const props = setup()
    await user.click(screen.getByRole('button', { name: 'Classroom actions' }))
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['Edit classroom', 'Roster PDF', 'Close classroom…', 'Delete'])
    expect(screen.queryByText(/Deactivate|Activate/)).toBeNull()
    await user.click(screen.getByRole('menuitem', { name: 'Close classroom…' }))
    expect(props.onClose).toHaveBeenCalled()
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('opens the roster page and deletes an empty classroom', async () => {
    const user = userEvent.setup()
    const props = setup()
    await user.click(screen.getByRole('button', { name: 'Classroom actions' }))
    await user.click(screen.getByRole('menuitem', { name: 'Roster PDF' }))
    expect(props.onRosterPdf).toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Classroom actions' }))
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }))
    expect(props.onDelete).toHaveBeenCalled()
  })

  it('disables Delete with the reason while students are in the classroom', async () => {
    const user = userEvent.setup()
    const props = setup({ canDelete: false })
    await user.click(screen.getByRole('button', { name: 'Classroom actions' }))
    const del = screen.getByRole('menuitem', { name: /^Delete/ })
    expect(del).toBeDisabled()
    expect(del).toHaveAccessibleDescription('Only a classroom with no students')
    await user.click(del)
    expect(props.onDelete).not.toHaveBeenCalled()
  })

  it('leaves Delete out for people who may not delete', async () => {
    const user = userEvent.setup()
    setup({ onDelete: undefined })
    await user.click(screen.getByRole('button', { name: 'Classroom actions' }))
    expect(screen.queryByRole('menuitem', { name: /Delete/ })).toBeNull()
  })

  it('offers Print ID cards only when the page passes it', async () => {
    const user = userEvent.setup()
    const props = setup({ onIdCards: vi.fn() })
    await user.click(screen.getByRole('button', { name: 'Classroom actions' }))
    await user.click(screen.getByRole('menuitem', { name: 'Print ID cards' }))
    expect(props.onIdCards).toHaveBeenCalled()
  })
})
