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
  it('marks a sheet that says it is a question', () => {
    expect(sheet({ question: true, showCloseButton: false }).classList).toContain('ef-sheet--ask')
  })

  it('leaves a busy form sheet alone when its close button hides', () => {
    expect(sheet({ showCloseButton: false }).classList).not.toContain('ef-sheet--ask')
  })
})
