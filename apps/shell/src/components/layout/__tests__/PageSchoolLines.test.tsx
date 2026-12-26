import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { PageSchoolLine } from '@edforge/ui'
import { PageSchoolLines } from '../PageSchoolLines'

const v2 = vi.hoisted(() => ({ on: true }))
vi.mock('../../../config/nav-v2', () => ({ v2FrameOn: () => v2.on }))
vi.mock('../SchoolLine', () => ({ SchoolLine: ({ plain }: { plain?: boolean }) => <button type="button" data-plain={plain}>Alder Ridge School</button> }))

const view = (page: boolean) => (
  <>
    {page && (
      <div data-testid="page">
        <h1>Grade 9 A</h1>
        <PageSchoolLine />
      </div>
    )}
    <PageSchoolLines />
  </>
)

describe('PageSchoolLines', () => {
  afterEach(() => {
    v2.on = true
  })

  it('draws the school line into the place a page offers, and takes it away with the page', () => {
    const { rerender } = render(view(true))
    expect(screen.getByTestId('page')).toContainElement(screen.getByRole('button', { name: 'Alder Ridge School' }))
    rerender(view(false))
    expect(screen.queryByRole('button', { name: 'Alder Ridge School' })).toBeNull()
  })

  it('draws the plain line into a place that asks for it', () => {
    const at = (plain: boolean) => (
      <>
        <PageSchoolLine plain={plain} />
        <PageSchoolLines />
      </>
    )
    const { unmount } = render(at(true))
    expect(screen.getByRole('button', { name: 'Alder Ridge School' })).toHaveAttribute('data-plain', 'true')
    unmount()
    render(at(false))
    expect(screen.getByRole('button', { name: 'Alder Ridge School' })).toHaveAttribute('data-plain', 'false')
  })

  it('draws nothing outside the v2 frame', () => {
    v2.on = false
    render(view(true))
    expect(screen.queryByRole('button', { name: 'Alder Ridge School' })).toBeNull()
  })
})
