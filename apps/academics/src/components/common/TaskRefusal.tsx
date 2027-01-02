/**
 * A task screen refusing someone, as drawn: on a phone or a touch screen the
 * bar names the task, the line sits under it and the foot holds only the way
 * out; on a computer a plain head. No trail either way.
 */
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useFramePage, useDockPlace } from '@edforge/config/dock-place'
import { NoAccess, PageHero, useIsPhone, useMediaQuery, useShellTaskBarShown, useTaskFrame } from '@edforge/ui'
import { useTermLine } from '../../hooks/useTermLine'

function TouchChrome({ title, onLeave }: { title: string; onLeave: () => void }) {
  useDockPlace({ shape: 'task', kind: 'Student' })
  useTaskFrame({ title, onCancel: onLeave })
  return null
}

export function TaskRefusal({ page, title, who, leave, onLeave }: { page: string; title: string; who: string; leave: string; onLeave: () => void }) {
  useFramePage()
  const line = useTermLine()
  const phone = useIsPhone()
  const coarse = useMediaQuery('(hover: none) and (pointer: coarse)')
  const taskBar = useShellTaskBarShown()
  const touch = phone || coarse
  return (
    <div data-no-trail="" className="mx-auto w-full touch:max-w-190">
      {touch && <TouchChrome title={page} onLeave={onLeave} />}
      {touch && taskBar ? (
        <p className="mb-4 mt-2 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{line}</p>
      ) : (
        <PageHero variant="page" title={page} description={line} descriptionBelow />
      )}
      <div className="mt-4">
        <NoAccess title={title} who={who} />
      </div>
      {touch &&
        createPortal(
          <div className="ef-savebar" data-device={phone ? 'phone' : 'ipad'}>
            <button type="button" className="circ ef-glass-clear-control" onClick={onLeave} aria-label={phone ? leave : undefined}>
              <X aria-hidden="true" />
              <span className="nm">{leave}</span>
            </button>
          </div>,
          document.body,
        )}
    </div>
  )
}
