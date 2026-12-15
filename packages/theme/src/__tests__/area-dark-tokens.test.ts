import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const CSS = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../base.css'), 'utf8')
const dark = CSS.slice(CSS.indexOf('\n.dark {'))
const token = (block: string, name: string) => block.match(new RegExp(`\\s${name}:\\s*([0-9 ]+);`))?.[1]

describe('landing v3.1 dark area tokens', () => {
  it.each(['academics', 'people', 'finance'])('%s area reads the dark mark triplet', (area) => {
    const mark = token(dark, `--area-${area}-mark`)
    expect(mark).toBeTruthy()
    expect(token(dark, `--area-${area}`)).toBe(mark)
  })

  it('keeps the light values', () => {
    const light = CSS.slice(0, CSS.indexOf('\n.dark {'))
    expect(token(light, '--area-academics')).toBe('92 57 169')
    expect(token(light, '--area-finance-tile')).toBe('63 128 216')
  })
})
