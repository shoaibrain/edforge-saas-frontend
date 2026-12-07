/**
 * HQ QA P1-8 (#978): the list kit's controls take a 44 px hit area on touch
 * (below 1024 px, or a coarse pointer) and keep their desktop size with a
 * mouse. jsdom applies no media queries, so this checks the classes; the
 * measured hit areas are in e2e/tests/shell/touch-targets.spec.ts.
 */
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { Checkbox } from '../../forms/Checkbox'
import { ListToolbar } from '../../hig/ListToolbar'
import { FilterChips } from '../FilterChips'
import { Pager } from '../Pager'
import { PillSelect } from '../PillSelect'

const THEME = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../theme/src/index.css'), 'utf8')

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

const classes = (el: Element) => (el.getAttribute('class') ?? '').split(/\s+/)

describe('touch targets in the list kit (HQ QA P1-8)', () => {
  it('defines touch: as below 1024 px or a coarse pointer', () => {
    expect(THEME.replace(/\s+/g, ' ')).toContain('@custom-variant touch { @media (max-width: 1023px), (pointer: coarse) { @slot; } }')
  })

  it('grows a row checkbox to 44 × 44 on touch; a labelled one keeps its label as the target', () => {
    render(
      <>
        <Checkbox size="sm" aria-label="Select Aarav" checked={false} onChange={vi.fn()} />
        <Checkbox size="sm" label="Email receipts" checked={false} onChange={vi.fn()} />
      </>,
    )
    const row = classes(screen.getByRole('checkbox', { name: 'Select Aarav' }))
    expect(row).toEqual(expect.arrayContaining(['inset-0', 'touch:h-11', 'touch:w-11', 'touch:inset-auto']))
    expect(classes(screen.getByRole('checkbox', { name: 'Email receipts' }))).not.toContain('touch:h-11')
  })

  it('sizes the pager, its rows-per-page select, filter chips and pills for touch, keeping the desktop size', () => {
    render(
      <>
        <Pager page={1} pages={3} from={1} to={25} total={60} size={25} onPage={vi.fn()} onSize={vi.fn()} />
        <FilterChips label="Grade" chips={[{ id: '9', label: 'Grade 9', pressed: false }]} onPick={vi.fn()} />
        <PillSelect label="Status" value="active" options={[{ value: 'active', label: 'Active' }]} onChange={vi.fn()} />
      </>,
    )
    const next = classes(screen.getByRole('button', { name: /next/i }))
    expect(next).toEqual(expect.arrayContaining(['h-8', 'min-w-8', 'touch:h-11', 'touch:min-w-11']))
    expect(classes(screen.getByRole('combobox'))).toEqual(expect.arrayContaining(['h-8', 'touch:h-11']))
    expect(classes(screen.getByRole('button', { name: 'Grade 9' }))).toEqual(expect.arrayContaining(['h-8', 'touch:h-11']))
    expect(classes(screen.getByRole('button', { name: /Status/ }))).toEqual(expect.arrayContaining(['h-10', 'touch:h-11']))
  })

  it('gives every control on the desktop toolbar line 44 px on touch, the list’s own end controls included', () => {
    const { container } = render(
      <ListToolbar layout="desktop" listName="students" search="" onSearch={vi.fn()} chips={[]} onRemoveChip={vi.fn()} end={<button type="button">Export</button>} />,
    )
    const line = container.querySelector('[data-layout="desktop"] > div')!
    expect(classes(line)).toContain('touch:[&_:is(button,a[href],select)]:min-h-11')
    expect(classes(screen.getByRole('searchbox').parentElement!)).toEqual(expect.arrayContaining(['h-10', 'touch:h-11']))
  })
})
