/**
 * The editor both writes of Periods and bells open (P-8 boards 7 and 8): a
 * side panel on tablet and desktop, the page still beside it, with Save and
 * Delete at its foot; a sheet on the phone with Cancel and Save in its header
 * and Delete at the end of the sheet. Delete asks once, in the panel.
 */
import { useState, type ReactNode } from 'react'
import { Trash2, X } from 'lucide-react'
import { Button, Drawer, Sheet } from '@edforge/ui'
import { cn } from '@/lib/utils'
import { usePeriodText } from './view'

export interface EditorPanelProps {
  phone: boolean
  open: boolean
  title: string
  onClose: () => void
  saveLabel: string
  onSave: () => void
  saving: boolean
  /** Absent for something not saved yet. */
  onDelete?: () => void
  deleteLabel?: string
  /** The question Delete asks before it deletes. */
  confirmDelete?: string
  deleting?: boolean
  /** The last failed write, in words. */
  error?: string | null
  children: ReactNode
}

const TAP = 'h-11 min-h-11'

export function EditorPanel({ phone, open, title, onClose, saveLabel, onSave, saving, onDelete, deleteLabel, confirmDelete, deleting = false, error, children }: EditorPanelProps) {
  const { t } = usePeriodText()
  const [asking, setAsking] = useState(false)
  const busy = saving || deleting

  const remove = onDelete && (
    <div className="flex flex-col gap-2">
      {asking ? (
        <div role="group" aria-label={deleteLabel} className="flex flex-col gap-3 rounded-xl bg-[rgb(var(--state-danger-bg))] p-3">
          <p className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">{confirmDelete}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" className={TAP} onClick={() => setAsking(false)} disabled={deleting}>
              {t('periods.write.keep')}
            </Button>
            <Button variant="danger" className={TAP} onClick={onDelete} isLoading={deleting}>
              {deleteLabel}
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="outline" className={cn(TAP, 'gap-2 text-[rgb(var(--state-danger-fg))]')} onClick={() => setAsking(true)} disabled={busy}>
          <Trash2 aria-hidden="true" className="h-4 w-4" />
          {deleteLabel}
        </Button>
      )}
    </div>
  )

  const alert = error ? (
    <p role="alert" className="m-0 rounded-xl bg-[rgb(var(--state-danger-bg))] px-3 py-2.5 text-sm text-[rgb(var(--state-danger-fg))]">
      {error}
    </p>
  ) : null

  if (phone) {
    return (
      <Sheet
        open={open}
        onClose={onClose}
        title={title}
        closeDisabled={busy}
        closeOnBack
        showCloseButton={false}
        icon={
          <button type="button" onClick={onClose} disabled={busy} className="-ms-2 min-h-11 px-2 text-phone-subhead text-[rgb(var(--tint))] disabled:opacity-50">
            {t('periods.write.cancel')}
          </button>
        }
        headerActions={
          <button type="button" onClick={onSave} disabled={busy} aria-busy={saving || undefined} className="-me-2 min-h-11 px-2 text-phone-subhead font-semibold text-[rgb(var(--tint))] disabled:opacity-50">
            {t('periods.write.save')}
          </button>
        }
      >
        <div className="flex flex-col gap-4">
          {alert}
          {children}
          {remove}
        </div>
      </Sheet>
    )
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={title}
      closeDisabled={busy}
      showCloseButton={false}
      headerActions={
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label={t('periods.write.close')}
          className="-my-2 -me-3 flex h-11 w-11 items-center justify-center rounded-full text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))] disabled:opacity-50"
        >
          <X aria-hidden="true" className="h-5 w-5" />
        </button>
      }
      footer={
        <div className="flex flex-col gap-2 border-t border-[rgb(var(--border-primary)/0.15)] px-6 py-4">
          {asking ? (
            remove
          ) : (
            <div className="flex gap-2">
              <Button className={cn(TAP, 'flex-1 rounded-full')} onClick={onSave} isLoading={saving} disabled={deleting}>
                {saveLabel}
              </Button>
              {remove}
            </div>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {alert}
        {children}
      </div>
    </Drawer>
  )
}
