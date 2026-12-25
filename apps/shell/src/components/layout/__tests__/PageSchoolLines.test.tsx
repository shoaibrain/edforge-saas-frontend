import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { PageSchoolLine } from '@edforge/ui'
import { PageSchoolLines } from '../PageSchoolLines'

const v2 = vi.hoisted(() => ({ on: true }))
vi.mock('../../../config/nav-v2', () => ({ v2FrameOn: () => v2.on }))
vi.mock('../SchoolLine', () => ({ SchoolLine: ({ plain }: { plain?: boolean }) => (plain ? <span>Alder Ridge School</span> : <button type="button">Alder Ridge School</button>) }))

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

  it('draws nothing outside the v2 frame', () => {
    v2.on = false
    render(view(true))
    expect(screen.queryByRole('button', { name: 'Alder Ridge School' })).toBeNull()
  })

  it('names the school without the switcher where the page asks for the plain line', () => {
    render(
      <>
        <PageSchoolLine plain />
        <PageSchoolLines />
      </>,
    )
    expect(screen.getByText('Alder Ridge School')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Alder Ridge School' })).toBeNull()
  })
})
