// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { compareFinish } from './finish.mjs'

const frame = {
  colorScheme: 'light',
  tapHighlight: 'rgba(0, 0, 0, 0)',
  selection: 'rgb(220, 230, 255) / rgb(20, 40, 120)',
  rootBar: 0,
  rootOverscroll: 'auto',
  scrollers: [{ thickness: 8, width: 'thin', color: 'rgb(150, 150, 150) rgba(0, 0, 0, 0)', overscroll: 'contain' }],
  autofill: true,
  controls: { checkbox: { appearance: 'none', accent: 'auto', ownFont: false } },
  pickers: 0,
  focus: { outline: 'solid', outlineColor: 'rgb(0, 100, 255)', ring: false },
}
const names = (r: Partial<typeof frame>) => compareFinish(frame, { ...frame, ...r }).map((f: { name: string }) => f.name)

describe('browser-defaults finish (G-13)', () => {
  it('passes a page that finishes like its frame', () => {
    expect(names({})).toEqual([])
  })

  it.each([
    ['color-scheme', { colorScheme: 'normal' }],
    ['tap highlight', { tapHighlight: 'rgba(0, 0, 0, 0.4)' }],
    ['text selection', { selection: 'rgb(0, 120, 215) / rgb(255, 255, 255)' }],
    ['page scroll bar', { rootBar: 15 }],
    ['scroll bars', { scrollers: [{ thickness: 15, width: 'auto', color: 'auto', overscroll: 'auto' }] }],
    ['autofill styled', { autofill: false }],
    ['native pickers', { pickers: 1 }],
    ['checkbox control look', { controls: { checkbox: { appearance: 'auto', accent: 'auto', ownFont: false } } }],
    ['focus ring', { focus: { outline: 'auto', outlineColor: 'rgb(16, 16, 16)', ring: false } }],
  ])('fails %s left at the browser default', (name, r) => {
    expect(names(r as Partial<typeof frame>)).toEqual([name])
  })
})
