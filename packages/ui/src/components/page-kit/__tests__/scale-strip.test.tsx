/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * S6-11: the scale strip (R4-4) at 10 classrooms (one tile each) and at 114
 * (one row per grade, one square per classroom, least taken first).
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { i18n, initI18n } from '@edforge/i18n'
import { SCALE_TILE_LIMIT, ScaleStrip, scaleCounts, type ScaleRoom } from '../ScaleStrip'
import { expectAccessible } from './a11y-check'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

afterEach(async () => {
  cleanup()
  if (i18n.language !== 'en') await i18n.changeLanguage('en')
})

/** The sample school: Grade 1 A to 10 A, four taken, six not marked. */
const TEN: ScaleRoom[] = [
  [29, 30],
  [null, 28],
  [27, 28],
  [27, 28],
  [25, 27],
  [null, 26],
  [null, 26],
  [null, 26],
  [null, 26],
  [null, 25],
].map(([present, students], i) => ({
  id: `g${i + 1}a`,
  name: `Grade ${i + 1} A`,
  code: `${i + 1} A`,
  grade: `Grade ${i + 1}`,
  students: students as number,
  present: present as number | null,
  href: `/classrooms/g${i + 1}a`,
}))

/** A large school for scale: 114 classrooms in 19 grade groups, long names. Deterministic. */
const GROUPS: Array<[string, number, string]> = [
  ['Montessori Nursery', 4, 'Nursery'],
  ['Lower Kindergarten', 5, 'LKG'],
  ['Upper Kindergarten', 5, 'UKG'],
  ...Array.from({ length: 10 }, (_, i): [string, number, string] => [`Grade ${i + 1}`, i < 4 ? 8 : i < 6 ? 7 : 6, `Grade ${i + 1}`]),
  ['Grade 11 Science (Biology and Computer)', 5, '11 Science'],
  ['Grade 11 Management, Hotel and Travel', 7, '11 Mgmt'],
  ['Grade 11 Humanities', 3, '11 Hum.'],
  ['Grade 12 Science (Biology and Computer)', 5, '12 Science'],
  ['Grade 12 Management, Hotel and Travel', 7, '12 Mgmt'],
  ['Grade 12 Humanities', 3, '12 Hum.'],
]
const BIG: ScaleRoom[] = GROUPS.flatMap(([grade, sections, short], gi) =>
  Array.from({ length: sections }, (_, si) => {
    const i = gi * 9 + si
    const students = 24 + ((i * 7) % 11)
    const done = gi >= 3 && gi <= 8 ? (i * 5) % 7 !== 0 : (i * 11) % 5 === 0
    return {
      id: `r${gi}-${si}`,
      name: `${grade} ${'ABCDEFGH'[si]}`,
      code: `${short} ${'ABCDEFGH'[si]}`,
      grade,
      gradeShort: short,
      students,
      present: done ? students - ((i * 3) % 5) : null,
      href: `/classrooms/r${gi}-${si}`,
    }
  }),
)

describe('ScaleStrip at 10 classrooms', () => {
  it('draws one tile per classroom, five to a row and ten from 1280 px, by short code', async () => {
    const { container } = render(<ScaleStrip rooms={TEN} />)
    const list = screen.getByRole('list', { name: 'Classrooms today' })
    expect(list).toHaveClass('grid-cols-5', 'xl:grid-cols-10')
    const tiles = within(list).getAllByRole('link')
    expect(tiles).toHaveLength(10)
    expect(tiles[0]).toHaveTextContent('1 A 29 of 30')
    expect(tiles[0]).not.toHaveTextContent('Grade 1 A')
    expect(tiles[0]).toHaveAttribute('title', 'Grade 1 A')
    expect(tiles[0]).toHaveAttribute('href', '/classrooms/g1a')
    expect(screen.queryByText('Taken')).toBeNull()
    await expectAccessible(container)
  })

  it('names each tile for screen readers, fills a taken one with a bar to scale and outlines one not marked in gold', () => {
    render(<ScaleStrip rooms={TEN} />)
    const taken = screen.getByRole('link', { name: 'Grade 1 A: 29 of 30 present' })
    expect(taken).toHaveClass('bg-[rgb(var(--crayon-teal-soft))]')
    expect(taken.querySelector('i')).toHaveStyle({ width: '97%' })
    const notMarked = screen.getByRole('link', { name: 'Grade 2 A: not marked yet, 28 students' })
    expect(notMarked).toHaveTextContent('2 A Not marked')
    expect(notMarked).toHaveClass('shadow-[inset_0_0_0_1.5px_rgb(var(--crayon-gold))]')
  })

  it('counts a classroom of one student in the singular', () => {
    render(<ScaleStrip rooms={[{ ...TEN[1], students: 1 }]} />)
    expect(screen.getByRole('link', { name: 'Grade 2 A: not marked yet, 1 student' })).toBeInTheDocument()
  })

  it('counts a taken classroom of one student in the singular', () => {
    render(<ScaleStrip rooms={[{ ...TEN[1], students: 1, taken: true }]} />)
    expect(screen.getByRole('link', { name: 'Grade 2 A: taken, 1 student' })).toBeInTheDocument()
  })

  it('keeps tiles up to 12 classrooms and switches to grade rows at 13', () => {
    const twelve = Array.from({ length: SCALE_TILE_LIMIT }, (_, i) => ({ ...TEN[i % 10], id: `t${i}`, grade: `Grade ${i}` }))
    const { unmount } = render(<ScaleStrip rooms={twelve} />)
    expect(screen.getByRole('list', { name: 'Classrooms today' })).toBeInTheDocument()
    unmount()
    render(<ScaleStrip rooms={[...twelve, { ...TEN[0], id: 't12', grade: 'Grade 12' }]} />)
    expect(screen.getByRole('list', { name: 'Classrooms today, by grade' })).toBeInTheDocument()
  })
})

describe('ScaleStrip at 114 classrooms', () => {
  it('draws one row per grade and one square per classroom, two columns of rows from 1280 px', async () => {
    const { container } = render(<ScaleStrip rooms={BIG} />)
    const list = screen.getByRole('list', { name: 'Classrooms today, by grade' })
    const rows = within(list).getAllByRole('listitem')
    expect(rows).toHaveLength(19)
    expect(within(list).getAllByRole('link')).toHaveLength(114)
    expect(list).toHaveClass('xl:grid-cols-2', 'xl:grid-flow-col', 'xl:grid-rows-[repeat(var(--rows),auto)]')
    expect(list.style.getPropertyValue('--rows')).toBe('10')
    await expectAccessible(container)
  })

  it('sorts grades least taken first, each row ending "N of M taken" (a phone reads "N/M")', () => {
    render(<ScaleStrip rooms={BIG} />)
    const rows = within(screen.getByRole('list', { name: 'Classrooms today, by grade' })).getAllByRole('listitem')
    const shares = rows.map((row) => {
      const squares = within(row).getAllByRole('link')
      const taken = squares.filter((s) => s.dataset.state !== 'not-marked').length
      expect(row).toHaveTextContent(`${taken}/${squares.length}${taken} of ${squares.length} taken`)
      return taken / squares.length
    })
    expect(shares).toEqual([...shares].sort((a, b) => a - b))
  })

  it('sinks a finished grade to the bottom and quiets its name', () => {
    const done = BIG.map((r) => (r.grade === 'Montessori Nursery' ? { ...r, present: r.students } : r))
    render(<ScaleStrip rooms={done} />)
    const rows = within(screen.getByRole('list', { name: 'Classrooms today, by grade' })).getAllByRole('listitem')
    const last = rows[rows.length - 1]
    expect(last).toHaveTextContent('Montessori Nursery')
    expect(within(last).getByText('Montessori Nursery').parentElement).toHaveClass('font-medium', 'text-[rgb(var(--text-secondary))]')
    expect(within(rows[0]).getAllByText(/./)[0].parentElement).toHaveClass('font-semibold')
  })

  it('puts the full grade name from 1280 px and the short name below it, the full name always in the tooltip', () => {
    render(<ScaleStrip rooms={BIG} />)
    const full = screen.getByText('Grade 11 Management, Hotel and Travel')
    expect(full).toHaveClass('hidden', 'xl:inline')
    expect(screen.getByText('11 Mgmt')).toHaveClass('xl:hidden')
    expect(full.parentElement).toHaveAttribute('title', 'Grade 11 Management, Hotel and Travel')
    expect(full.parentElement).toHaveClass('truncate')
  })

  it('draws a square filled when taken, outlined in gold when not marked, with a red foot at 3 or more absent, and counts the same squares as scaleCounts', () => {
    render(<ScaleStrip rooms={BIG} />)
    const squares = within(screen.getByRole('list', { name: 'Classrooms today, by grade' })).getAllByRole('link')
    const counts = scaleCounts(BIG)
    expect(squares.filter((s) => s.dataset.state === 'not-marked')).toHaveLength(counts.notMarked)
    expect(squares.filter((s) => s.dataset.state === 'absent')).toHaveLength(counts.threePlusAbsent)
    expect(counts.taken + counts.notMarked).toBe(114)
    expect(counts.threePlusAbsent).toBeGreaterThan(0)
    const foot = squares.find((s) => s.dataset.state === 'absent')!
    expect(foot).toHaveClass('bg-[rgb(var(--crayon-teal))]', 'shadow-[inset_0_-5px_0_rgb(var(--crayon-red))]')
    expect(squares.find((s) => s.dataset.state === 'not-marked')).toHaveClass('shadow-[inset_0_0_0_1.5px_rgb(var(--crayon-gold))]')
    expect(squares[0]).toHaveClass('h-3.25', 'w-3.25', 'md:h-4', 'md:w-4')
    expect(screen.getByText('Taken')).toBeInTheDocument()
    expect(screen.getByText('3 or more absent')).toBeInTheDocument()
    expect(screen.getByText('Not-marked grades first')).toBeInTheDocument()
  })

  it('opens the classroom a square stands for', () => {
    const onOpen = vi.fn()
    render(<ScaleStrip rooms={BIG} onOpen={onOpen} />)
    const room = BIG.find((r) => r.present !== null)!
    const square = screen.getByRole('link', { name: `${room.name}: ${room.present} of ${room.students} present` })
    expect(square).toHaveAttribute('href', room.href)
    fireEvent.click(square)
    expect(onOpen).toHaveBeenCalledWith(room)
  })

  it('writes counts in Nepali digits and Nepali word order under ne', async () => {
    await i18n.changeLanguage('ne')
    render(<ScaleStrip rooms={BIG} />)
    const rows = within(screen.getByRole('list', { name: 'आजका कक्षाकोठा, कक्षा अनुसार' })).getAllByRole('listitem')
    const last = rows[rows.length - 1]
    expect(last.textContent).toMatch(/^.+[०-९]+\/[०-९]+[०-९]+ मध्ये [०-९]+ लिइयो$/)
    expect(within(last).getAllByText(/^[०-९]+$/)[0].tagName).toBe('B')
    expect(screen.getByText('३ वा बढी अनुपस्थित')).toBeInTheDocument()
  })
})

describe('scaleCounts', () => {
  it('counts absent as students − present unless the absent count is given', () => {
    const base = { id: 'a', name: 'Grade 1 A', code: '1 A', grade: 'Grade 1', students: 30 }
    expect(scaleCounts([{ ...base, present: 27 }]).threePlusAbsent).toBe(1)
    expect(scaleCounts([{ ...base, present: 27, absent: 2 }]).threePlusAbsent).toBe(0)
    expect(scaleCounts([{ ...base, present: null }])).toEqual({ classrooms: 1, taken: 0, notMarked: 1, threePlusAbsent: 0 })
  })
})

describe('the target line and a roll whose attendees are not counted (S9-05)', () => {
  it('marks the target on each bar and fills a classroom below it gold', () => {
    const { container } = render(<ScaleStrip rooms={TEN} target={90} />)
    // 29 of 30 is 96.7 %, 25 of 27 is 92.6 %; 27 of 28 is 96.4 %: all at or over 90.
    expect(container.querySelectorAll('[data-target]')).toHaveLength(4)
    expect(container.querySelectorAll('[data-below-target]')).toHaveLength(0)
    const low = render(<ScaleStrip rooms={[{ ...TEN[0], present: 24 }]} target={90} />)
    expect(low.container.querySelectorAll('[data-below-target]')).toHaveLength(1)
    expect((low.container.querySelector('[data-target]') as HTMLElement).style.left).toBe('90%')
  })

  it('without a target, draws no line and no gold', () => {
    const { container } = render(<ScaleStrip rooms={TEN} />)
    expect(container.querySelectorAll('[data-target], [data-below-target]')).toHaveLength(0)
  })

  it('a taken roll whose attendees the server does not count reads Taken, with no count or bar', () => {
    render(<ScaleStrip rooms={[{ ...TEN[0], present: null, taken: true }]} />)
    const tile = screen.getByRole('link', { name: 'Grade 1 A: taken, 30 students' })
    expect(tile).toHaveTextContent('1 A Taken')
    expect(scaleCounts([{ ...TEN[0], present: null, taken: true }])).toMatchObject({ taken: 1, notMarked: 0 })
  })
})
