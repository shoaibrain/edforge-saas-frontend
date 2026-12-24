// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { MOCKED_API, NOTE, check, internalIds, sampleTenantId } from './capture-flags.mjs'

const SAMPLE = sampleTenantId()
const REAL = { VITE_API_URL: 'https://api.example.test' }
const dirs: string[] = []
const built = (files: Record<string, string>) => {
  const dir = mkdtempSync(join(tmpdir(), 'capture-flags-'))
  dirs.push(dir)
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(dir, name, '..'), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  return dir
}
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })))

describe('the sample school is internal only in the mocked build', () => {
  it('adds the sample school to the mocked build, keeping any listed tenant', () => {
    expect(internalIds({ VITE_API_URL: MOCKED_API })).toEqual([SAMPLE])
    expect(internalIds({ VITE_API_URL: MOCKED_API, VITE_INTERNAL_TENANT_IDS: 'a, b' })).toEqual(['a', 'b', SAMPLE])
  })

  it('never adds it to a build for a real API', () => {
    expect(internalIds(REAL)).toEqual([])
    expect(internalIds({ ...REAL, VITE_INTERNAL_TENANT_IDS: 'a' })).toEqual(['a'])
  })

  it('fails a real-API build that names it, carries its id or the capture note', () => {
    expect(check(built({ 'index.html': '<html></html>', 'static/js/a.js': 'x("a")' }), REAL)).toEqual([])
    expect(check(built({ 'static/js/async/1.js': `x("${SAMPLE}")` }), REAL)).toEqual(["static/js/async/1.js carries the sample school's tenant id"])
    expect(check(built({ [NOTE]: '{}' }), REAL)).toEqual([`${NOTE} is in a build for a real API`])
    expect(check(built({}), { ...REAL, VITE_INTERNAL_TENANT_IDS: SAMPLE })).toEqual(['VITE_INTERNAL_TENANT_IDS names the sample school in a build for a real API'])
  })

  it('leaves the mocked build alone', () => {
    expect(check(built({ 'static/js/a.js': `x("${SAMPLE}")`, [NOTE]: '{}' }), { VITE_API_URL: MOCKED_API })).toEqual([])
  })
})
