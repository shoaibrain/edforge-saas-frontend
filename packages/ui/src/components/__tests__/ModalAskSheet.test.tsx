import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Modal } from '../Modal'

const sheet = (props: Partial<Parameters<typeof Modal>[0]>) => {
  render(
    <Modal open onClose={() => {}} title="Leave without saving?" description="Your marks will be lost." presentation="sheet" {...props}>
      <button type="button">Leave</button>
    </Modal>,
  )
  return document.querySelector('[data-sheet]')!
}

describe('Modal question sheet spacing', () => {
  it('marks a sheet that only asks', () => {
    expect(sheet({ showCloseButton: false }).classList).toContain('ef-sheet--ask')
  })

  it('leaves a sheet with a close button or a pinned footer alone', () => {
    expect(sheet({}).classList).not.toContain('ef-sheet--ask')
    document.body.innerHTML = ''
    expect(sheet({ showCloseButton: false, footer: <button type="button">Save</button> }).classList).not.toContain('ef-sheet--ask')
  })
})
