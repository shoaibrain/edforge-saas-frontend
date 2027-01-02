import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { MobilePageFrame } from '..'
import { resetViewport, setPhone } from '../../../../../../test-utils/phone'

afterEach(() => resetViewport())

describe('a pushed record with a face at large text', () => {
  it('lets the name go under the face when there is no room beside it', () => {
    setPhone()
    render(
      <MobilePageFrame title="Grace Nguyen" chrome="pushed" back={{ label: 'Staff', href: '/people' }} leading={<span>GN</span>}>
        <p>Record</p>
      </MobilePageFrame>,
    )
    const column = screen.getByRole('heading', { name: 'Grace Nguyen' }).parentElement!
    expect(column.className).toContain('min-w-[min(12rem,100%)]')
    expect(column.parentElement!.className).toContain('flex-wrap')
  })
})
