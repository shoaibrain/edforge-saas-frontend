/// <reference types="@testing-library/jest-dom" />
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { LoginState } from '../ProfileHeader'

const label = (key: 'has' | 'none') => (key === 'has' ? 'Can sign in' : 'No login yet')

describe('LoginState', () => {
  it('says the student can sign in', () => {
    render(<LoginState hasLogin label={label} />)
    expect(screen.getByText('Can sign in')).toBeInTheDocument()
  })

  it('says the student has no login yet', () => {
    render(<LoginState hasLogin={false} label={label} />)
    expect(screen.getByText('No login yet')).toBeInTheDocument()
  })

  it('draws nothing when the server did not say', () => {
    const { container } = render(<LoginState hasLogin={undefined} label={label} />)
    expect(container).toBeEmptyDOMElement()
  })
})
