import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PlaceAssignmentsSync } from '../PlaceAssignmentsSync'

vi.mock('@edforge/api-client/hooks', () => ({
  useResidences: () => ({ data: {} }),
  useMyTrips: () => ({ data: {} }),
  useOwnAccount: () => ({ data: undefined }),
}))
vi.mock('../../../stores/auth.store', () => ({
  useAuthStore: (pick: (s: unknown) => unknown) => pick({ user: { id: 'u', globalRole: 'Staff' } }),
}))
vi.mock('../../../stores/app.store', () => ({
  useAppStore: (pick: (s: unknown) => unknown) => pick({ activeSchoolId: 's' }),
}))
vi.mock('../../../lib/shell-people', () => ({ rolesAt: () => ['Staff'], isPortalRole: () => false }))

describe('PlaceAssignmentsSync', () => {
  it('draws nothing and breaks nothing when an answer has another shape', () => {
    expect(() => render(<QueryClientProvider client={new QueryClient()}><PlaceAssignmentsSync /></QueryClientProvider>)).not.toThrow()
  })
})
