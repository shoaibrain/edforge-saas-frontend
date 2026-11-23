/// <reference types="@testing-library/jest-dom" />
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { ClassroomActionsMenu } from '../ClassroomActionsMenu'

vi.mock('../../../lib/i18n', () => ({ useAcademicsI18n: () => ({ t: (k: string) => k }) }))

describe('ClassroomActionsMenu and closing', () => {
  it('has no Close item while closing is switched off', () => {
    render(<ClassroomActionsMenu onEdit={vi.fn()} onRosterPdf={vi.fn()} canDelete />)
    fireEvent.click(screen.getByRole('button', { name: 'classrooms.aria.sectionActions' }))
    expect(screen.queryByRole('menuitem', { name: /classrooms.actions.closeClassroom/ })).not.toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /classrooms.actions.editSection/ })).toBeInTheDocument()
  })

  it('shows Close when the page passes it (flag on)', () => {
    render(<ClassroomActionsMenu onEdit={vi.fn()} onRosterPdf={vi.fn()} onClose={vi.fn()} canDelete />)
    fireEvent.click(screen.getByRole('button', { name: 'classrooms.aria.sectionActions' }))
    expect(screen.getByRole('menuitem', { name: /classrooms.actions.closeClassroom/ })).toBeInTheDocument()
  })
})
