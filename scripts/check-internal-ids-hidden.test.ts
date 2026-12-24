// @vitest-environment node
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { buildList, listedIds, scan } from './check-internal-ids-hidden.mjs'

const dirs: string[] = []
const built = (files: Record<string, string>) => {
  const dir = mkdtempSync(join(tmpdir(), 'ids-hidden-'))
  dirs.push(dir)
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(dir, name, '..'), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  return dir
}
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })))
const run = (dir: string, ids: string) => {
  try {
    return { code: 0, out: execFileSync('node', ['scripts/check-internal-ids-hidden.mjs', dir], { env: { ...process.env, VITE_INTERNAL_TENANT_IDS: ids }, stdio: 'pipe' }).toString() }
  } catch (e) {
    const err = e as { status: number; stderr: Buffer; stdout: Buffer }
    return { code: err.status, out: err.stdout.toString() + err.stderr.toString() }
  }
}

describe('no listed tenant id is in the build output', () => {
  it('finds an id in any file, passes when only hashes ship', () => {
    expect(listedIds(' a-1, b-2 ,')).toEqual(['a-1', 'b-2'])
    expect(scan(built({ 'static/js/1.js': 'x("deadbeef")', 'index.html': '<html>' }), ['tenant-test-1']).found).toBe(false)
    expect(scan(built({ 'static/js/async/9.js': 'x("tenant-test-1")' }), ['tenant-test-1']).found).toBe(true)
  })

  it('prints pass or fail, never the id or the file that held it', () => {
    const fail = run(built({ 'static/js/async/9.js': 'x("tenant-test-1")' }), 'other, tenant-test-1')
    expect(fail.code).toBe(1)
    expect(fail.out).toMatch(/FAIL/)
    expect(fail.out).not.toMatch(/tenant-test-1|9\.js|other/)
    const pass = run(built({ 'a.js': 'x' }), 'tenant-test-1')
    expect(pass.code).toBe(0)
    expect(pass.out).toMatch(/pass/)
    expect(pass.out).not.toMatch(/tenant-test-1/)
  })

  it('reads the list from the shell .env files as well as the environment, as the bundler does', async () => {
    const shell = built({ '.env.local': 'VITE_INTERNAL_TENANT_IDS=file-id-1, file-id-2\n', '.env.development': 'VITE_INTERNAL_TENANT_IDS=dev-id-1\n' })
    expect((await buildList(shell, {})).sort()).toEqual(['dev-id-1', 'file-id-1', 'file-id-2'])
    expect((await buildList(shell, { VITE_INTERNAL_TENANT_IDS: 'env-id-1' })).sort()).toEqual(['dev-id-1', 'env-id-1', 'file-id-1', 'file-id-2'])
    expect(await buildList(built({ 'a.txt': '' }), {})).toEqual([])
  })
})
