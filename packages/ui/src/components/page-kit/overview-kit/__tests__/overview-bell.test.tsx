import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { OverviewBell, OverviewPair } from '..'

const P = (h: number, m: number) => h * 60 + m
const periods = [
  { start: P(9, 30), end: P(10, 15), own: true }, { start: P(10, 15), end: P(11, 0), own: true }, { start: P(11, 0), end: P(11, 45), own: false },
  { start: P(11, 45), end: P(12, 15), pause: true }, { start: P(12, 15), end: P(13, 0), own: true },
]

it('reads as one sentence, fills to now and hollows the periods that aren’t yours', () => {
  const { container } = render(<OverviewBell mine periods={periods} now={P(10, 48)} current="Period 2" next="2 more classes after this one" end="Dismissal 1:00 PM" label="Period 2 of 4. School ends at 1:00 PM." />)
  expect(screen.getByRole('img', { name: 'Period 2 of 4. School ends at 1:00 PM.' })).toBeInTheDocument()
  const segs = [...container.querySelectorAll('[role=img] > div:first-child > span[style*="flex"]')] as HTMLElement[]
  expect(segs).toHaveLength(5)
  expect((segs[0].firstElementChild as HTMLElement).style.width).toBe('100%')
  expect((segs[1].firstElementChild as HTMLElement).style.width).toBe('73%')
  expect(segs[2].className).toContain('bg-transparent')
  expect(segs[3].className).toContain('h-1')
  expect(screen.getByText('Dismissal 1:00 PM')).toBeInTheDocument()
})

it('draws nothing without periods', () => {
  const { container } = render(<OverviewBell periods={[]} now={0} end="" label="" />)
  expect(container).toBeEmptyDOMElement()
})

it('pairs two blocks, the wide one taking the bigger share', () => {
  const { container } = render(<OverviewPair wide={1}><section>a</section><section>b</section></OverviewPair>)
  expect((container.firstElementChild!.children[1] as HTMLElement).className).toContain('flex-[999_1_440px]')
})
