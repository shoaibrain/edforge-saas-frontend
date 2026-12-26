import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useOffOffline } from '../useOffOffline'

function Page({ onPress, ready = true }: { onPress: (name: string) => void; ready?: boolean }) {
  const root = useOffOffline()
  if (!ready) return null
  return (
    <div ref={root}>
      {['Take a payment', 'Send 2 receipts', 'Find a cover', 'See 24 late invoices'].map((name) => (
        <button key={name} type="button" onClick={() => onPress(name)}>{name}</button>
      ))}
    </div>
  )
}

const press = () => screen.getAllByRole('button').forEach((b) => fireEvent.click(b))

afterEach(() => vi.restoreAllMocks())

describe('Today with no internet', () => {
  it('turns off what pays or sends and leaves looking on', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const onPress = vi.fn()
    render(<Page onPress={onPress} />)
    press()
    expect(onPress.mock.calls.flat()).toEqual(['Find a cover', 'See 24 late invoices'])
    expect(screen.getByRole('button', { name: 'Take a payment' })).toHaveAttribute('aria-disabled', 'true')
  })

  it('turns them off on a page drawn after the connection went', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const onPress = vi.fn()
    const { rerender } = render(<Page onPress={onPress} ready={false} />)
    rerender(<Page onPress={onPress} />)
    press()
    expect(onPress.mock.calls.flat()).toEqual(['Find a cover', 'See 24 late invoices'])
  })

  it('turns them back on with the connection', () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const onPress = vi.fn()
    render(<Page onPress={onPress} />)
    online.mockReturnValue(true)
    fireEvent(window, new Event('online'))
    press()
    expect(onPress).toHaveBeenCalledTimes(4)
    expect(screen.getByRole('button', { name: 'Take a payment' })).not.toHaveAttribute('aria-disabled')
  })
})
