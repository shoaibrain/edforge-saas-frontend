import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NoSchool } from '../NoSchool'

const read = vi.hoisted(() => ({ value: {} as Record<string, unknown> }))

vi.mock('@tanstack/react-query', () => ({ useQuery: () => read.value }))

describe('NoSchool', () => {
  beforeEach(() => {
    read.value = { data: { items: [] }, isLoading: false, isError: false }
  })

  it('says only that there is no school when the calendar was read', () => {
    render(<NoSchool schoolId="s" today="2027-02-13" />)
    expect(screen.getByText('No school today')).toBeInTheDocument()
    expect(screen.queryByText(/Couldn’t load/)).not.toBeInTheDocument()
  })

  it('says the school calendar couldn’t load, with a way to read it again', () => {
    const refetch = vi.fn()
    read.value = { data: undefined, isLoading: false, isError: true, refetch }
    render(<NoSchool schoolId="s" today="2027-02-13" />)
    expect(screen.getByText('Couldn’t load the school calendar.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(refetch).toHaveBeenCalled()
  })
})
