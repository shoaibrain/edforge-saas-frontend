/**
 * The run as a job you can leave: drafting counts the students settled,
 * issuing counts the invoices the server answered for, and
 * Hide, which keeps the run going on the page and shows the result when it ends.
 */
import { useState } from 'react'
import { useTranslation } from '@edforge/i18n'
import { Button, Modal } from '@edforge/ui'

export function BillIssuing({ title, done, count }: { title: string; done: number; count: number }) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`bill.issuing.${key}`, o)
  const [hidden, setHidden] = useState(false)
  const shown = Math.min(done, count)
  const pct = count > 0 ? Math.round((shown / count) * 100) : 0
  return (
    <Modal open={!hidden} presentation="auto" size="sm" onClose={() => setHidden(true)} title={title}>
      <div className="flex flex-col gap-3">
        <p className="text-sm tabular-nums text-[rgb(var(--text-primary))]">{k('progress', { done: shown, count })}</p>
        <div role="progressbar" aria-valuemin={0} aria-valuemax={count} aria-valuenow={shown} aria-label={k('progress', { done: shown, count })} className="h-1.5 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]">
          <i className="block h-full rounded-full bg-[rgb(var(--tint))] transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${pct}%` }} />
        </div>
        <p className="text-sm text-[rgb(var(--text-secondary))]">{k('hint')}</p>
        <Button variant="secondary" className="w-full" onClick={() => setHidden(true)}>
          {k('hide')}
        </Button>
      </div>
    </Modal>
  )
}
