/// <reference types="@testing-library/jest-dom" />
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'

const refetch = vi.fn()
let state: { children: unknown[]; isLoading: boolean; error: unknown } = { children: [], isLoading: false, error: null }
vi.mock('../../../hooks/useParentChildren', () => ({ useParentChildren: () => ({ ...state, refetch }) }))
vi.mock('@tanstack/react-router', () => ({ Outlet: () => null }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }))
vi.mock('../../../components/layout/ErrorBoundary', () => ({ RouteErrorBoundary: ({ children }: { children: React.ReactNode }) => <>{children}</> }))

import ParentPortalLayout from '../ParentPortalLayout'

describe('parent portal when the scope is unavailable', () => {
  it('shows an error with Retry for a 503, not "no children"', () => {
    state = { children: [], isLoading: false, error: { response: { status: 503, data: { code: 'SCOPE_UNAVAILABLE' } } } }
    render(<ParentPortalLayout />)
    expect(screen.getByText('scope.unavailable')).toBeInTheDocument()
    expect(screen.queryByText('noChildren.title')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'scope.retry' }))
    expect(refetch).toHaveBeenCalled()
  })

  it('says no children only when the read succeeded and was empty', () => {
    state = { children: [], isLoading: false, error: null }
    render(<ParentPortalLayout />)
    expect(screen.getByText('noChildren.title')).toBeInTheDocument()
  })
})
