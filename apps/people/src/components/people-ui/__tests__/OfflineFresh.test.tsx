/**
 * FR-1 on the staff list, leave board and staff attendance day: no line while
 * online with nothing waiting; offline, one "No internet · as of …" line.
 */
import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import type * as Ui from '@edforge/ui'
import { OfflineFresh } from '../OfflineFresh'

let online = true
vi.mock('@edforge/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof Ui>()),
  useOnlineStatus: () => online,
}))

initI18n()
afterEach(() => {
  cleanup()
  online = true
})

const AS_OF = Date.parse('2026-12-16T03:55:00Z')

describe('OfflineFresh', () => {
  it('draws nothing while online and nothing waits', () => {
    const { container } = render(<OfflineFresh asOf={AS_OF} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('says how old the page is once offline', () => {
    online = false
    render(<OfflineFresh asOf={AS_OF} />)
    expect(screen.getByText(/^No internet · as of /)).toBeInTheDocument()
  })

  it('draws nothing offline before anything was read', () => {
    online = false
    const { container } = render(<OfflineFresh asOf={null} />)
    expect(container).toBeEmptyDOMElement()
  })
})
