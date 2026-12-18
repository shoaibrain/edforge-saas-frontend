/**
 * A school's logo is read with the token (R4B-7) and shown in its mark, with
 * the monogram while there is none.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const api = vi.hoisted(() => ({ apiGetImage: vi.fn() }))
vi.mock('@edforge/api-client', async (importOriginal) => ({ ...(await importOriginal<object>()), apiGetImage: api.apiGetImage }))

import { Monogram } from '../../components/layout/SchoolSwitcher'
import { logoOf } from '../../lib/school-logo'

let client: QueryClient
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
const create = vi.fn(() => 'blob:logo-1')
const revoke = vi.fn()

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke })
})
afterEach(() => {
  api.apiGetImage.mockReset()
  create.mockClear()
  revoke.mockClear()
})

describe('a school mark', () => {
  it('shows the logo when the school has one and the monogram otherwise', async () => {
    api.apiGetImage.mockRejectedValue(Object.assign(new Error('404'), { code: 'SCHOOL_LOGO_NOT_FOUND' }))
    const { container, rerender } = render(<Monogram name="Shree Janata School" logoUrl="/schools/s1/logo?v=1" />, { wrapper })
    await new Promise((r) => setTimeout(r, 20))
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('[data-initials]')).not.toBeNull()
    api.apiGetImage.mockResolvedValue(new Blob(['x'], { type: 'image/png' }))
    rerender(<Monogram name="Shree Janata School" logoUrl="/schools/s1/logo?v=2" />)
    await waitFor(() => expect(container.querySelector('img')).toHaveAttribute('src', 'blob:logo-1'))
    expect(screen.queryByRole('img', { name: /./ })).toBeNull()
  })

  it('takes a logo path only when the school read carries one', () => {
    expect(logoOf({ logoUrl: '/schools/s1/logo?v=1' })).toBe('/schools/s1/logo?v=1')
    expect(logoOf({})).toBeUndefined()
    expect(logoOf(null)).toBeUndefined()
  })
})
