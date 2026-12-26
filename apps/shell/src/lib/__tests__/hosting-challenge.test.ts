/**
 * The hosting's browser check: the page reloads itself only when nothing can be lost,
 * never twice in a row, and no refused request is sent again.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import axios, { AxiosError, type AxiosAdapter } from 'axios'
import { toast } from 'sonner'
import { installHostingGuard, writesInFlight } from '@edforge/api-client/hosting-guard'
import { isRefusal, retryTransient } from '@edforge/api-client/errors'
import { installHostingChallengeRecovery } from '../hosting-challenge'

const reload = vi.fn()
const openCheck = vi.fn()
let uninstall: () => void

const challenged: AxiosAdapter = async (config) => {
  throw new AxiosError('Request failed', 'ERR_BAD_REQUEST', config, {}, {
    status: 403, statusText: 'Forbidden', data: '<!DOCTYPE html>', headers: { 'x-vercel-mitigated': 'challenge' }, config,
  })
}

function client() {
  const instance = axios.create()
  installHostingGuard(instance)
  return instance
}
const read = () => client().get('/x', { adapter: challenged }).catch((e: unknown) => e)
const action = () => (vi.mocked(toast.error).mock.calls.at(-1)?.[1] as unknown as { action: { onClick: () => void } }).action

beforeEach(() => {
  sessionStorage.clear()
  window.history.replaceState(null, '', '/finance')
  vi.spyOn(toast, 'error').mockImplementation(() => 'id')
  uninstall = installHostingChallengeRecovery({ reload, openCheck })
})
afterEach(() => {
  uninstall()
  vi.restoreAllMocks()
  reload.mockReset()
  openCheck.mockReset()
})

describe('a browser check in place of an API answer', () => {
  it('reloads an untouched page once, then asks', async () => {
    await read()
    expect(reload).toHaveBeenCalledTimes(1)
    await read()
    expect(reload).toHaveBeenCalledTimes(1)
    action().onClick()
    expect(reload).toHaveBeenCalledTimes(2)
  })

  it('never reloads by itself over something the person did, and keeps the page', async () => {
    document.body.innerHTML = '<input />'
    document.querySelector('input')!.dispatchEvent(new Event('input', { bubbles: true }))
    await read()
    expect(reload).not.toHaveBeenCalled()
    action().onClick()
    expect(openCheck).toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
  })

  it('counts a key pressed on the page', async () => {
    document.body.innerHTML = '<button />'
    document.querySelector('button')!.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }))
    await read()
    expect(reload).not.toHaveBeenCalled()
  })

  it('does not count a link pressed to get here', async () => {
    document.body.innerHTML = '<a href="/finance">Payments</a>'
    document.querySelector('a')!.addEventListener('click', (e) => e.preventDefault())
    document.querySelector('a')!.click()
    await read()
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('sends a refused payment once and never reloads for it', async () => {
    const send = vi.fn(challenged)
    await client().post('/finance/payments', {}, { adapter: send }).catch(() => undefined)
    expect(send).toHaveBeenCalledTimes(1)
    expect(reload).not.toHaveBeenCalled()
    expect(writesInFlight()).toBe(0)
  })

  it('waits while a save is on its way', async () => {
    let finish = () => {}
    const slow: AxiosAdapter = (config) => new Promise((resolve) => {
      finish = () => resolve({ data: {}, status: 200, statusText: 'OK', headers: {}, config })
    })
    const saving = client().put('/x', {}, { adapter: slow })
    await vi.waitFor(() => expect(writesInFlight()).toBe(1))
    await read()
    expect(reload).not.toHaveBeenCalled()
    finish()
    await saving
    expect(writesInFlight()).toBe(0)
  })

  it('is not a refusal and is not asked again by a query', async () => {
    const error = await read()
    expect(isRefusal(error)).toBe(false)
    expect(retryTransient(3)(0, error)).toBe(false)
  })
})
