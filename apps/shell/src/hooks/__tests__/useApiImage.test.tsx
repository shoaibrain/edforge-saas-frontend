/**
 * Logos and photos are read with the token as blobs, cached by their
 * versioned path, and shown through an object URL revoked on unmount (R4B-7).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, renderHook, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const api = vi.hoisted(() => ({ apiGetImage: vi.fn() }))
vi.mock('@edforge/api-client', async (importOriginal) => ({ ...(await importOriginal<object>()), apiGetImage: api.apiGetImage }))

import { useApiImage } from '../useApiImage'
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

describe('useApiImage', () => {
  it('reads nothing without a path', async () => {
    const { result } = renderHook(() => useApiImage(undefined), { wrapper })
    await new Promise((r) => setTimeout(r, 10))
    expect(result.current).toBeNull()
    expect(api.apiGetImage).not.toHaveBeenCalled()
  })

  it('gives an object URL for an image, revoked on unmount, and reads a path once', async () => {
    api.apiGetImage.mockResolvedValue(new Blob(['x'], { type: 'image/png' }))
    const one = renderHook(() => useApiImage('/schools/s1/logo?v=3'), { wrapper })
    await waitFor(() => expect(one.result.current).toBe('blob:logo-1'))
    const two = renderHook(() => useApiImage('/schools/s1/logo?v=3'), { wrapper })
    await waitFor(() => expect(two.result.current).toBe('blob:logo-1'))
    expect(api.apiGetImage).toHaveBeenCalledTimes(1)
    one.unmount()
    expect(revoke).toHaveBeenCalledWith('blob:logo-1')
  })

  it('is null when the body is not an image or the read fails', async () => {
    api.apiGetImage.mockResolvedValueOnce(new Blob(['aGVsbG8='], { type: 'text/plain' }))
    const text = renderHook(() => useApiImage('/schools/s1/logo?v=1'), { wrapper })
    await new Promise((r) => setTimeout(r, 20))
    expect(text.result.current).toBeNull()
    api.apiGetImage.mockRejectedValueOnce(Object.assign(new Error('404'), { status: 404, code: 'SCHOOL_LOGO_NOT_FOUND' }))
    const missing = renderHook(() => useApiImage('/schools/s1/logo?v=2'), { wrapper })
    await new Promise((r) => setTimeout(r, 20))
    expect(missing.result.current).toBeNull()
  })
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
