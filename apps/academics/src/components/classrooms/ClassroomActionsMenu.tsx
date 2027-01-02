/**
 * The classroom banner's ⋯ menu: Edit classroom, Roster PDF, Close classroom
 * and Delete. Delete is offered only to people who may delete, and works only
 * for a classroom with no students (the server refuses the rest). Deactivate
 * is gone: the update endpoint ignores it. A closed classroom can't be edited.
 */
import { useState } from 'react'
import { Archive, FileDown, IdCard, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { cn } from '@edforge/ui'
import { useAcademicsI18n } from '../../lib/i18n'

export function ClassroomActionsMenu({
  onEdit,
  onRosterPdf,
  onIdCards,
  onClose,
  onDelete,
  canDelete,
}: {
  /** Omitted for a closed classroom. */
  onEdit?: () => void
  onRosterPdf: () => void
  /** Only for the roles the server lets print them, while ID cards are on. */
  onIdCards?: () => void
  /** Omitted while closing classrooms is switched off (acadSectionClosedLock). */
  onClose?: () => void
  /** Missing when the user can't delete classrooms. */
  onDelete?: () => void
  /** The server deletes only a classroom with no students. */
  canDelete: boolean
}) {
  const { t } = useAcademicsI18n()
  const [isOpen, setIsOpen] = useState(false)
  const item = 'flex items-center gap-2 w-full px-3 py-2 text-sm text-left transition-colors'
  const plain = cn(item, 'text-text-secondary hover:text-text-primary hover:bg-surface-secondary')
  const danger = cn(item, 'text-text-secondary hover:text-[rgb(var(--state-danger-fg))] hover:bg-[rgb(var(--state-danger-bg))] focus-visible:text-[rgb(var(--state-danger-fg))]')
  const pick = (fn: () => void) => () => {
    setIsOpen(false)
    fn()
  }
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="p-2 rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-secondary transition-colors"
        aria-label={t('classrooms.aria.sectionActions')}
        aria-expanded={isOpen}
        aria-haspopup="menu"
      >
        <MoreHorizontal className="w-5 h-5" aria-hidden="true" />
      </button>
      {isOpen && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setIsOpen(false)} aria-hidden="true" />
          <div className="absolute right-0 z-20 mt-1 w-60 rounded-lg bg-surface-primary border border-border-primary shadow-lg py-1" role="menu" aria-label={t('classrooms.aria.sectionActions')}>
            {onEdit && (
              <button type="button" role="menuitem" onClick={pick(onEdit)} className={plain}>
                <Pencil className="w-4 h-4" aria-hidden="true" />
                {t('classrooms.actions.editSection')}
              </button>
            )}
            <button type="button" role="menuitem" onClick={pick(onRosterPdf)} className={plain}>
              <FileDown className="w-4 h-4" aria-hidden="true" />
              {t('classrooms.actions.printRoster')}
            </button>
            {onIdCards && (
              <button type="button" role="menuitem" onClick={pick(onIdCards)} className={plain}>
                <IdCard className="w-4 h-4" aria-hidden="true" />
                {t('classrooms.actions.printIdCards')}
              </button>
            )}
            <div className="border-t border-border-secondary my-1" role="separator" />
            {onClose && (
              <button type="button" role="menuitem" onClick={pick(onClose)} className={danger}>
                <Archive className="w-4 h-4" aria-hidden="true" />
                {t('classrooms.actions.closeClassroom')}
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                role="menuitem"
                onClick={pick(onDelete)}
                disabled={!canDelete}
                aria-describedby={canDelete ? undefined : 'classroom-delete-why'}
                className={cn(danger, 'disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent disabled:hover:text-text-secondary')}
              >
                <Trash2 className="w-4 h-4 flex-none" aria-hidden="true" />
                <span className="flex flex-col">
                  {t('classrooms.actions.deleteClassroom')}
                  {!canDelete && (
                    <span id="classroom-delete-why" className="text-xs text-text-tertiary">
                      {t('classrooms.actions.deleteOnlyEmpty')}
                    </span>
                  )}
                </span>
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
}
