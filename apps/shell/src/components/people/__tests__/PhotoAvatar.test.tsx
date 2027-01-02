/** A face whose photo is behind sign-in: read with the token in its 96px copy, never handed to an <img> as an API path. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'

const read = vi.hoisted(() => vi.fn((_path: string | null | undefined) => null as string | null))
vi.mock('@edforge/api-client/photos', async (importOriginal) => ({ ...(await importOriginal<object>()), useApiImage: read }))

import { PhotoAvatar } from '../PhotoAvatar'

beforeEach(() => read.mockReset().mockReturnValue(null))

describe('PhotoAvatar', () => {
  it('shows the photo it read, asking for the small copy', () => {
    read.mockReturnValue('blob:face')
    const { container } = render(<PhotoAvatar name="Allison Porter" photoUrl="/staff/s1/photo?v=3" />)
    expect(read).toHaveBeenCalledWith('/staff/s1/photo?v=3&size=96')
    expect(container.querySelector('img')).toHaveAttribute('src', 'blob:face')
  })

  it('shows the initials while it reads, and never the API path', () => {
    const { container } = render(<PhotoAvatar name="Allison Porter" photoUrl="/staff/s1/photo?v=3" />)
    expect(container.querySelector('[data-initials="AP"]')).toBeInTheDocument()
    expect(container.querySelector('img')).toBeNull()
  })

  it('reads nothing for a face without a photo', () => {
    const { container } = render(<PhotoAvatar name="Allison Porter" />)
    expect(container.querySelector('[data-initials="AP"]')).toBeInTheDocument()
    expect(read).not.toHaveBeenCalled()
  })
})
