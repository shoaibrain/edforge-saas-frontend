// @vitest-environment node
/**
 * Every staff avatar in People goes through StaffAvatar, which shows the
 * person's own photo (A-1, FS-10): a bare personPicture('staff', id) would
 * drop it.
 */
import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

const SRC = resolve(__dirname, '..')

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) {
      if (name !== '__tests__') sources(path, out)
    } else if (/\.tsx?$/.test(name)) out.push(path)
  }
  return out
}

describe('staff avatars', () => {
  it('never draw a staff picture without the photo', () => {
    const hits = sources(SRC)
      .filter((f) => /personPicture\(\s*'staff'|RowInitials|personKind="staff"/.test(readFileSync(f, 'utf8')))
      .map((f) => relative(SRC, f))
    // The profile's head is the Record kit's: it reads the photo the way StaffAvatar does (useApiImage, rowPhotoPath).
    expect(hits).toEqual(['components/people-ui/StaffAvatar.tsx', 'routes/staff/profile.tsx'])
  })
})
