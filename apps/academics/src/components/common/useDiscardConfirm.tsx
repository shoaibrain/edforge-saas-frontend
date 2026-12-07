/**
 * "Discard your changes?" before a dirty form closes (#470): the app's own
 * ConfirmSheet, translated and keyboard-accessible, in place of the browser's
 * window.confirm. Render `sheet` inside the form's Modal so it stacks on top.
 */
import { useState } from 'react'
import { ConfirmSheet } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'

export function useDiscardConfirm(dirty: boolean, close: () => void) {
  const { t } = useTranslation('common')
  const [asking, setAsking] = useState(false)

  const requestClose = () => {
    if (dirty) setAsking(true)
    else close()
  }

  const sheet = (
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
        close()
      }}
      onCancel={() => setAsking(false)}
    />
  )

  return { requestClose, sheet }
}
