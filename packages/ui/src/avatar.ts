/**
 * Local avatar generation (decision D-8), shared by every app.
 *
 * Avatars are rendered in the browser with @dicebear/core + @dicebear/collection
 * and returned as `data:` URIs. No request leaves the page, so no name or id
 * reaches a third party, and avatars still render on filtered school networks.
 *
 * Seed with an opaque id (studentId, staffId, userId). Never seed a person's
 * avatar with their name.
 *
 * Imported as `@edforge/ui/avatar`, not from the package root: the root is a
 * Module Federation eager singleton, so everything it exports ships in every
 * container. Through this subpath each app bundles only the styles it calls
 * (the functions are stateless, so per-container copies are safe).
 *
 * Only academics uses it. Finance, people and shell show `<Avatar>` CSS
 * initials, which cost no bundle bytes (the styles are ~110 KB gzip each).
 */

import { createAvatar, type Options, type Style } from '@dicebear/core'
import { adventurer, lorelei } from '@dicebear/collection'

export interface AvatarOptions {
  size?: number
  backgroundColor?: string[]
  radius?: number
}

const DEFAULT_BG = ['b6e3f4', 'c0aede', 'd1d4f9', 'ffd5dc', 'ffdfbf']

const cache = new Map<string, string>()

function render<O extends object>(name: string, style: Style<O>, seed: string, options: AvatarOptions = {}): string {
  const { size = 64, backgroundColor = DEFAULT_BG, radius = 50 } = options
  const key = `${name}|${seed}|${size}|${radius}|${backgroundColor.join(',')}`
  const hit = cache.get(key)
  if (hit) return hit
  const uri = createAvatar(style, { seed, size, radius, backgroundColor } as Partial<O & Options>).toDataUri()
  cache.set(key, uri)
  return uri
}

export function getStudentAvatar(studentId: string, options?: AvatarOptions): string {
  return render('adventurer', adventurer, studentId, options)
}

export function getStaffAvatar(staffId: string, options?: AvatarOptions): string {
  return render('lorelei', lorelei, staffId, options)
}
