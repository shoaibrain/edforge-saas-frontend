/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StandardsTab } from '../StandardsTab'

const backendPending = vi.fn()
const perms = { create: true }
vi.mock('@edforge/abac', () => ({ useResourcePermissions: () => ({ create: perms.create }) }))
vi.mock('../../../../lib/backend-pending', () => ({ backendPending: (...a: unknown[]) => backendPending(...a) }))

beforeEach(() => {
  backendPending.mockClear()
  perms.create = true
})

describe('StandardsTab', () => {
  it('explains what is coming and what the tab will show', () => {
    render(<StandardsTab />)
    expect(screen.getByRole('heading', { name: 'Standards come next' })).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'What this tab will show' })).getAllByRole('listitem').map((li) => li.querySelector('b')?.textContent)).toEqual(['Learning outcomes', 'Aligned', 'Assessed this year'])
  })

  it('Import a framework says it waits on the backend', async () => {
    render(<StandardsTab />)
    await userEvent.click(screen.getByRole('button', { name: 'Import a framework' }))
    expect(backendPending).toHaveBeenCalledWith('Import a framework', ['GET /academics/learning-standards (edforge#1255)'], { everyClick: true })
  })

  it('hides Import without permission to create courses', () => {
    perms.create = false
    render(<StandardsTab />)
    expect(screen.queryByRole('button', { name: 'Import a framework' })).not.toBeInTheDocument()
  })
})
