/// <reference types="@testing-library/jest-dom" />
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { ReadState, type Read } from '../ReadState'

const read = (over: Partial<Read> = {}): Read => ({ data: [], isError: false, error: null, refetch: vi.fn(), ...over })
const draw = (reads: Read[]) => render(<ReadState reads={reads} title="Couldn't load the bills">{() => <p>No bills</p>}</ReadState>)

describe('ReadState', () => {
  afterEach(cleanup)

  it('says nothing about the content until every read has answered', () => {
    draw([read(), read({ data: undefined })])
    expect(screen.queryByText('No bills')).toBeNull()
  })

  it('shows a failed read with Try again, and retries only that one', () => {
    const fine = read()
    const failed = read({ data: undefined, isError: true, error: new Error('down') })
    draw([fine, failed])
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't load the bills")
    fireEvent.click(screen.getByRole('button'))
    expect(failed.refetch).toHaveBeenCalled()
    expect(fine.refetch).not.toHaveBeenCalled()
  })

  it('shows a refusal as a refusal, with nothing to retry', () => {
    draw([read({ data: undefined, isError: true, error: { response: { status: 403 } } })])
    expect(screen.getByRole('alert')).not.toHaveTextContent("Couldn't load the bills")
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('keeps the last answer when a later read fails', () => {
    draw([read({ isError: true, error: new Error('down') })])
    expect(screen.getByText('No bills')).toBeInTheDocument()
  })
})
