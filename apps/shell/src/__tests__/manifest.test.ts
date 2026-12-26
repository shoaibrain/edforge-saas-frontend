/**
 * S1-14: the web app manifest an installed EdForge reads. Standalone from
 * /home over the whole origin, one stable id, any orientation, a maskable
 * icon with the mark in its safe zone, and the three HIG G-11 shortcuts.
 * Every icon it names is in public/.
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public')
const manifest = JSON.parse(readFileSync(join(PUBLIC, 'manifest.json'), 'utf8')) as {
  id: string
  start_url: string
  scope: string
  display: string
  orientation: string
  icons: Array<{ src: string; sizes: string; type: string; purpose?: string }>
  shortcuts: Array<{ name: string; url: string; icons?: Array<{ src: string }> }>
}

function pngSize(file: string): [number, number] {
  const b = readFileSync(file)
  expect(b.subarray(1, 4).toString()).toBe('PNG')
  return [b.readUInt32BE(16), b.readUInt32BE(20)]
}

describe('manifest.json (S1-14)', () => {
  it('opens standalone at /home over the whole site, with one stable id and any orientation', () => {
    expect(manifest).toMatchObject({ id: '/', start_url: '/home', scope: '/', display: 'standalone', orientation: 'any' })
  })

  it('paints the splash and the status bar with the page ground', () => {
    const tokens = readFileSync(join(PUBLIC, '../../../packages/theme/src/tokens.css'), 'utf8')
    const rgb = /--background-primary: (\d+) (\d+) (\d+);/.exec(tokens)!.slice(1).map(Number)
    const ground = `#${rgb.map((n) => n.toString(16).padStart(2, '0')).join('')}`
    expect(manifest).toMatchObject({ background_color: ground, theme_color: ground })
    expect(readFileSync(join(PUBLIC, '../index.html'), 'utf8')).toContain(`<meta name="theme-color" content="${ground}" />`)
  })

  it('has a 512 maskable icon', () => {
    expect(manifest.icons).toContainEqual({ src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' })
    expect(pngSize(join(PUBLIC, 'icon-maskable-512.png'))).toEqual([512, 512])
  })

  it('offers Take a payment, Take attendance and Students as shortcuts', () => {
    expect(manifest.shortcuts.map((s) => [s.name, s.url])).toEqual([
      ['Take a payment', '/finance/payments/record'],
      ['Take attendance', '/academics/classrooms?tab=attendance'],
      ['Students', '/academics/students'],
    ])
  })

  it('names only icon files that exist, at the size it says', () => {
    const icons = [...manifest.icons, ...manifest.shortcuts.flatMap((s) => s.icons ?? [])]
    for (const icon of icons) {
      const file = join(PUBLIC, icon.src.replace(/^\//, ''))
      expect(existsSync(file), icon.src).toBe(true)
      const sizes = (icon as { sizes?: string }).sizes
      if (sizes && sizes !== 'any' && icon.src.endsWith('.png')) {
        const [w, h] = sizes.split('x').map(Number)
        expect(pngSize(file), icon.src).toEqual([w, h])
      }
    }
  })
})
