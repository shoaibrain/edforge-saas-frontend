/**
 * Logos and photos are read with the token as blobs, cached by their
 * versioned path, and shown through an object URL revoked on unmount (R4B-7);
 * rows ask for the 96px copy of an API photo (FS-10).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const api = vi.hoisted(() => ({ apiGetImage: vi.fn() }))
vi.mock('../index', async (importOriginal) => ({ ...(await importOriginal<object>()), apiGetImage: api.apiGetImage }))

import { rowPhotoPath, useApiImage } from '../photos'

const USER = '3f2a1b0c-1111-4222-8333-444455556666'
const STAFF = '9e8d7c6b-aaaa-4bbb-8ccc-ddddeeeeffff'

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
    await act(() => new Promise((r) => setTimeout(r, 20)))
    expect(text.result.current).toBeNull()
    api.apiGetImage.mockRejectedValueOnce(Object.assign(new Error('404'), { status: 404, code: 'SCHOOL_LOGO_NOT_FOUND' }))
    const missing = renderHook(() => useApiImage('/schools/s1/logo?v=2'), { wrapper })
    await act(() => new Promise((r) => setTimeout(r, 20)))
    expect(missing.result.current).toBeNull()
  })
})

describe('rowPhotoPath', () => {
  it('asks the API for the 96px copy of a user or staff photo, keeping the version', () => {
    expect(rowPhotoPath(`/users/${USER}/photo?v=3`)).toBe(`/users/${USER}/photo?v=3&size=96`)
    expect(rowPhotoPath(`/staff/${STAFF}/photo?v=a%2Fb`)).toBe(`/staff/${STAFF}/photo?v=a%2Fb&size=96`)
    expect(rowPhotoPath(`/users/${USER}/photo`)).toBe(`/users/${USER}/photo?size=96`)
    expect(rowPhotoPath(`/users/${USER}/photo?v=3&size=96`)).toBe(`/users/${USER}/photo?v=3&size=96`)
  })

  it('leaves a signed or absolute URL as it came, so its signature holds', () => {
    const signed = 'https://bucket.s3.amazonaws.com/photos/u.webp?X-Amz-Signature=abc&X-Amz-Expires=300'
    expect(rowPhotoPath(signed)).toBe(signed)
    expect(rowPhotoPath('https://api.test/users/u/photo?v=1')).toBe('https://api.test/users/u/photo?v=1')
    expect(rowPhotoPath('/schools/s/logo?v=1')).toBe('/schools/s/logo?v=1')
  })

  it('returns nothing without a path', () => {
    expect(rowPhotoPath(undefined)).toBeUndefined()
    expect(rowPhotoPath('')).toBeUndefined()
  })
})
