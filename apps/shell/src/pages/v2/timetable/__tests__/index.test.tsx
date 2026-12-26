// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import TimetablePage from '..'

const flags = vi.hoisted(() => ({ on: false }))
vi.mock('@edforge/abac', () => ({ useAcadFlag: () => flags.on }))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: () => 's' }))
vi.mock('../cover/CoverTask', () => ({ CoverTask: () => <p>Cover sheet</p> }))
vi.mock('../../../../components/layout/NotFound', () => ({ NotFound: () => <p>Not found</p> }))

describe('the cover sheet address', () => {
  afterEach(() => window.history.replaceState(null, '', '/'))
  const open = () => {
    window.history.replaceState(null, '', '/academics/timetable?view=cover&section=a&period=p')
    return render(<TimetablePage />)
  }

  it('opens the sheet only where Cover a class is switched on', () => {
    const { unmount } = open()
    expect(screen.getByText('Not found')).toBeInTheDocument()
    unmount()
    flags.on = true
    open()
    expect(screen.getByText('Cover sheet')).toBeInTheDocument()
  })
})
