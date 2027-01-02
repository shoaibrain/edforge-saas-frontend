import type { ReactNode } from 'react'
import { Modal, Sheet } from '@edforge/ui'

/**
 * The page's sheets and asks as the frame draws them: a plain box on a sheet or in the centre, with
 * the question and its line inside it. The dialog is still named by the question.
 */
export function DrawnBox({
  open,
  title,
  description,
  sheet,
  onClose,
  children,
}: {
  open: boolean
  title: string
  description: string
  sheet: boolean
  onClose: () => void
  children: ReactNode
}) {
  const body = (
    <div className="flex flex-col gap-3">
      <p aria-hidden="true" className="ef-display m-0 text-lg font-semibold leading-6.5 text-[rgb(var(--text-primary))]">
        {title}
      </p>
      <p className="m-0 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{description}</p>
      {children}
    </div>
  )
  // A plain element, not an aside, so the sheet's buttons are not a navigation landmark.
  return sheet ? (
    <Sheet open={open} onClose={onClose} ariaLabel={title} showCloseButton={false} panelElement="div" className="!bg-[rgb(var(--background-elevated))]">
      {body}
    </Sheet>
  ) : (
    <Modal
      open={open}
      onClose={onClose}
      title={<span className="sr-only">{title}</span>}
      size="md"
      showCloseButton={false}
      // The box as the frame draws it: its own title line, no rule, no edge.
      className="rounded-[20px] border-0 bg-[rgb(var(--background-elevated))] [&_.border-b]:border-b-0 [&_.border-b]:pb-0"
    >
      {body}
    </Modal>
  )
}
