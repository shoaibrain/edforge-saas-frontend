import { createElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, renderHook, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { setStorageOwnerSource, type StorageOwner } from '@edforge/config/user-storage'

vi.mock('../index', () => ({ apiGet: vi.fn() }))

import { apiGet } from '../index'
import {
  Feature,
  FEATURE_KEYS,
  LOCAL_DEFAULT_ON,
  buildTimeSwitches,
  featureSwitchesKey,
  isFeatureOn,
  localOffKeys,
  useFeature,
  useFeatureSwitches,
  withFeatures,
  type FeatureKey,
} from '../features'
import switchesSource from '../features/switches.ts?raw'

const apiGetMock = apiGet as unknown as ReturnType<typeof vi.fn>

let client: QueryClient
let owner: StorageOwner | null
const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children)

beforeEach(() => {
  vi.clearAllMocks()
  vi.unstubAllEnvs()
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  owner = { tenantId: 'tenant-a', userId: 'user-1' }
  setStorageOwnerSource(() => owner)
})
afterEach(() => {
  vi.unstubAllEnvs()
  setStorageOwnerSource(() => null)
})

const answer = (featureSwitches: unknown) => apiGetMock.mockResolvedValue({ regional: {}, featureSwitches })

describe('useFeature', () => {
  it('asks my/settings for the switches, once, without the 403 toast', async () => {
    answer({ acadLibrary: true })
    const { result } = renderHook(() => [useFeature('acadLibrary'), useFeature('acadTransport')], { wrapper })
    await waitFor(() => expect(result.current[0]).toBe(true))
    expect(apiGetMock).toHaveBeenCalledTimes(1)
    expect(apiGetMock).toHaveBeenCalledWith('/tenants/my/settings', { include: 'switches' }, { meta: { gracefulDegradation: true } })
    expect(client.getQueryData(['tenant', 'tenant-a', 'user-1', 'featureSwitches'])).toEqual({ acadLibrary: true })
  })

  it('keeps one answer per tenant and person', async () => {
    expect(featureSwitchesKey()).toEqual(['tenant', 'tenant-a', 'user-1', 'featureSwitches'])
    answer({ acadLibrary: true })
    const { result, rerender } = renderHook(() => useFeature('acadLibrary'), { wrapper })
    await waitFor(() => expect(result.current).toBe(true))

    owner = { tenantId: 'tenant-b', userId: 'user-2' }
    answer({ acadLibrary: false })
    rerender()
    expect(result.current).toBe(false)
    await waitFor(() => expect(client.getQueryData(featureSwitchesKey())).toEqual({ acadLibrary: false }))
    expect(apiGetMock).toHaveBeenCalledTimes(2)
    expect(client.getQueryData(['tenant', 'tenant-a', 'user-1', 'featureSwitches'])).toEqual({ acadLibrary: true })
  })

  it('is dark while the answer loads', () => {
    apiGetMock.mockReturnValue(new Promise(() => {}))
    const { result } = renderHook(() => useFeatureSwitches(), { wrapper })
    expect(result.current.status).toBe('loading')
    expect(result.current.isOn('acadLibrary')).toBe(false)
  })

  it('is dark when the read fails', async () => {
    apiGetMock.mockRejectedValue(Object.assign(new Error('boom'), { response: { status: 500 } }))
    const { result } = renderHook(() => useFeatureSwitches(), { wrapper })
    await waitFor(() => expect(result.current.status).toBe('error'))
    expect(result.current.isOn('acadLibrary')).toBe(false)
  })

  it('reads an explicit off, a missing key and a non-boolean as off', async () => {
    answer({ acadLibrary: false, acadTransport: 'on', acadDining: 1 })
    const { result } = renderHook(() => useFeatureSwitches(), { wrapper })
    await waitFor(() => expect(result.current.status).toBe('ready'))
    for (const key of ['acadLibrary', 'acadTransport', 'acadDining', 'acadInquiries'] as FeatureKey[]) {
      expect(result.current.isOn(key)).toBe(false)
    }
  })

  it('keeps every server feature dark when the server predates the switches', async () => {
    apiGetMock.mockResolvedValue({ regional: { defaultCurrency: 'NPR' } })
    const { result } = renderHook(() => useFeatureSwitches(), { wrapper })
    await waitFor(() => expect(result.current.status).toBe('ready'))
    expect(FEATURE_KEYS.filter((k) => !LOCAL_DEFAULT_ON.has(k)).some((k) => result.current.isOn(k))).toBe(false)
  })

  it('drops keys it does not know', async () => {
    answer({ acadLibrary: true, somethingElse: true })
    renderHook(() => useFeature('acadLibrary'), { wrapper })
    await waitFor(() => expect(client.getQueryData(featureSwitchesKey())).toEqual({ acadLibrary: true }))
  })
})

describe('Feature', () => {
  it('shows its children only when on, and the fallback otherwise', async () => {
    answer({ acadLibrary: true, acadTransport: false })
    render(
      createElement(
        QueryClientProvider,
        { client },
        createElement(Feature, { name: 'acadLibrary' }, createElement('span', null, 'Library')),
        createElement(Feature, { name: 'acadTransport', fallback: createElement('span', null, 'No buses') }, createElement('span', null, 'Buses')),
      ),
    )
    expect(screen.queryByText('Library')).toBeNull()
    expect(await screen.findByText('Library')).toBeTruthy()
    expect(screen.queryByText('Buses')).toBeNull()
    expect(screen.getByText('No buses')).toBeTruthy()
  })
})

describe('build-time switches', () => {
  it('turn listed keys on in a dev build, with no request', async () => {
    vi.stubEnv('PUBLIC_FEATURE_SWITCHES', 'acadLibrary, acadTransport,notAKey')
    const { result } = renderHook(() => useFeatureSwitches(), { wrapper })
    await waitFor(() => expect(result.current.status).toBe('ready'))
    expect(result.current.isOn('acadLibrary')).toBe(true)
    expect(result.current.isOn('acadTransport')).toBe(true)
    expect(result.current.isOn('acadDining')).toBe(false)
    expect(apiGetMock).not.toHaveBeenCalled()
  })

  it('are never read by a production build', () => {
    expect(buildTimeSwitches({ DEV: false, PUBLIC_FEATURE_SWITCHES: 'acadLibrary' })).toBeNull()
    expect(buildTimeSwitches({ DEV: true })).toBeNull()
    expect(buildTimeSwitches({ DEV: true, PUBLIC_FEATURE_SWITCHES: 'acadLibrary' })).toEqual({ acadLibrary: true })
  })

  it('are read as literal import.meta.env properties, the only form Rsbuild replaces at build time', () => {
    const source = switchesSource
    expect(source).toContain('import.meta.env.PUBLIC_FEATURE_SWITCHES')
    expect(source).toContain('import.meta.env.DEV')
    expect(source).not.toMatch(/import\.meta\.env(?![.\w])/)
  })
})

describe('v2Frame, the frame switch while old and new pages coexist', () => {
  it('is on at once, before and without any server answer, and after a failed read', async () => {
    apiGetMock.mockRejectedValue(new Error('offline'))
    const { result } = renderHook(() => useFeatureSwitches(), { wrapper })
    expect(result.current.status).toBe('loading')
    expect(result.current.isOn('v2Frame')).toBe(true)
    await waitFor(() => expect(result.current.status).toBe('error'))
    expect(result.current.isOn('v2Frame')).toBe(true)
    expect(await isFeatureOn(client, 'v2Frame')).toBe(true)
  })

  it('a server answer cannot turn it off', async () => {
    answer({ v2Frame: false, acadLibrary: true })
    const { result } = renderHook(() => useFeatureSwitches(), { wrapper })
    await waitFor(() => expect(result.current.status).toBe('ready'))
    expect(result.current.isOn('v2Frame')).toBe(true)
    expect(result.current.isOn('acadLibrary')).toBe(true)
  })

  it('a local build turns it off with -v2Frame, for a side-by-side with the old frame', () => {
    vi.stubEnv('PUBLIC_FEATURE_SWITCHES', 'acadLibrary,-v2Frame')
    const { result } = renderHook(() => useFeature('v2Frame'), { wrapper })
    expect(result.current).toBe(false)
    expect(localOffKeys({ DEV: false, PUBLIC_FEATURE_SWITCHES: '-v2Frame' }).size).toBe(0)
    expect([...localOffKeys({ DEV: true, PUBLIC_FEATURE_SWITCHES: '-v2Frame, -acadLibrary' })]).toEqual(['v2Frame'])
  })

  it('-v2Frame alone still asks the server for the school\'s switches; naming any key replaces them', () => {
    expect(buildTimeSwitches({ DEV: true, PUBLIC_FEATURE_SWITCHES: '-v2Frame' })).toBeNull()
    expect(buildTimeSwitches({ DEV: true, PUBLIC_FEATURE_SWITCHES: ' -v2Frame , ' })).toBeNull()
    expect(buildTimeSwitches({ DEV: true, PUBLIC_FEATURE_SWITCHES: 'acadLibrary,-v2Frame' })).toEqual({ acadLibrary: true })
    expect(buildTimeSwitches({ DEV: true, PUBLIC_FEATURE_SWITCHES: '' })).toEqual({})
  })
})

describe('route and nav helpers', () => {
  it('isFeatureOn reads the shared cache and is false on failure', async () => {
    answer({ acadLibrary: true })
    expect(await isFeatureOn(client, 'acadLibrary')).toBe(true)
    expect(await isFeatureOn(client, 'acadTransport')).toBe(false)
    expect(apiGetMock).toHaveBeenCalledTimes(1)

    const failing = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    apiGetMock.mockRejectedValue(new Error('offline'))
    expect(await isFeatureOn(failing, 'acadLibrary')).toBe(false)
  })

  it('withFeatures keeps ungated items and drops dark ones', () => {
    const items = [{ id: 'students' }, { id: 'library', feature: 'acadLibrary' as const }, { id: 'bus', feature: 'acadTransport' as const }]
    expect(withFeatures(items, (k) => k === 'acadLibrary').map((i) => i.id)).toEqual(['students', 'library'])
  })
})
