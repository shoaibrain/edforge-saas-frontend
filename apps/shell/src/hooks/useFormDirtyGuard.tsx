/**
 * useFormDirtyGuard Hook
 *
 * Prevents accidental data loss by:
 * 1. Adding a beforeunload warning when form has dirty state (the browser's
 *    own prompt is the only one allowed there)
 * 2. Providing a guarded close that asks in the app's ConfirmSheet, not
 *    window.confirm (#470). Render `discardSheet` inside the form's Modal.
 */

import { useEffect, useCallback, useState } from 'react'
import { ConfirmSheet } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'

interface UseFormDirtyGuardOptions {
  isDirty: boolean
  onClose: () => void
}

export function useFormDirtyGuard({ isDirty, onClose }: UseFormDirtyGuardOptions) {
  const { t } = useTranslation('common')
  const [asking, setAsking] = useState(false)

  // Warn before browser navigation / refresh
  useEffect(() => {
    if (!isDirty) return

    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault()
    }

    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [isDirty])

  // Guarded close: ask if dirty, otherwise close immediately
  const guardedClose = useCallback(() => {
    if (isDirty) setAsking(true)
    else onClose()
  }, [isDirty, onClose])

  const discardSheet = (
    <ConfirmSheet
      presentation="sheet"
      open={asking}
      title={t('confirmDiscard.title')}
      body={t('confirmDiscard.body')}
      confirmLabel={t('confirmDiscard.discard')}
      cancelLabel={t('confirmDiscard.keep')}
      tone="danger"
      onConfirm={() => {
        setAsking(false)
        onClose()
      }}
      onCancel={() => setAsking(false)}
    />
  )

  return { guardedClose, discardSheet }
}
