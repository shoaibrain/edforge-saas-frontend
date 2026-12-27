// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { sampleBuildDefines } from '../sample-build'

const captureFlags = readFileSync(new URL('../../../../scripts/capture-flags.mjs', import.meta.url), 'utf8')
const named = (name: string) => new RegExp(`${name} = '([^']+)'`).exec(captureFlags)?.[1] ?? ''
const MOCKED_API = named('MOCKED_API')
const SAMPLE_MARK = named('SAMPLE_MARK')

const mark = (api?: string) => JSON.parse(sampleBuildDefines(api)['import.meta.env.PUBLIC_SAMPLE_PARTS'])

describe('only the mocked capture build carries the sample mark', () => {
  it('marks the build whose API is the test mocks, as capture-flags names it', () => {
    expect(mark(MOCKED_API)).toBe(SAMPLE_MARK)
  })

  it('never marks a build for a real API', () => {
    for (const api of [undefined, '', 'https://api.example.test', 'http://localhost:3001', `${MOCKED_API}/`, 'https://localhost:9999']) expect(mark(api), String(api)).toBe('')
  })
})
