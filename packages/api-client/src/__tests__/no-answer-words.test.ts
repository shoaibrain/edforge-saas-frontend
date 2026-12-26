import { describe, expect, it } from 'vitest'
import { AxiosError } from 'axios'
import { asHostingFailure, readApiError } from '../errors'

const unanswered = (method: string, message = 'Network Error', code = 'ERR_NETWORK') => new AxiosError(message, code, { method } as never)
const said = (error: unknown) => readApiError(asHostingFailure(error)).message

describe('a request that got no answer', () => {
  it('says what to do next, never the transport’s own words', () => {
    expect(said(unanswered('get'))).toBe('Couldn’t reach EdForge. Check your connection and try again.')
    expect(said(unanswered('post'))).toBe('No answer came back, so this may have been saved. Check before trying again.')
    expect(said(unanswered('get', 'timeout of 30000ms exceeded', 'ECONNABORTED'))).not.toContain('timeout')
  })

  it('never says a dry run may have been saved, however it is sent', () => {
    for (const config of [{ method: 'post', data: '{"students":[],"dryRun":true}' }, { method: 'post', params: { dryRun: 'true' } }, { method: 'delete', url: '/schools/s1?dryRun=true' }]) {
      expect(said(new AxiosError('Network Error', 'ERR_NETWORK', config as never))).toBe('Couldn’t reach EdForge. Check your connection and try again.')
    }
    expect(said(new AxiosError('Network Error', 'ERR_NETWORK', { method: 'post', data: '{"dryRun":false}' } as never))).toContain('may have been saved')
  })

  it('leaves a cancelled request alone', () => {
    expect(said(unanswered('get', 'canceled', 'ERR_CANCELED'))).toBe('canceled')
  })
})
