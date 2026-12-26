/** What one student of the run gets: the server's lines for them, one student at a time. */
import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button } from '@edforge/ui'
import { Paper } from './BillPreview'
import type { BillSample } from './useBillMany'

export function ManyPreview({
  samples,
  nameOf,
  gradeLabel,
  label,
  due,
  checking,
  money,
}: {
  samples: readonly BillSample[]
  nameOf: (studentId: string) => string | undefined
  gradeLabel: (grade: string) => string
  label: string
  due: string
  checking: boolean
  money: (n: number) => string
}) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`bill.preview.${key}`, o)
  const [at, setAt] = useState(0)
  if (samples.length === 0) return null
  const i = Math.min(at, samples.length - 1)
  const s = samples[i]!
  const name = nameOf(s.studentId)
  const position = k('position', { n: i + 1, total: samples.length })
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <Button variant="secondary" className="h-11 w-11 p-0" disabled={i === 0} onClick={() => setAt(i - 1)} aria-label={k('previous')}>
          <ChevronLeft aria-hidden="true" className="h-4 w-4" />
        </Button>
        <p aria-live="polite" className="m-0 text-center text-sm text-[rgb(var(--text-secondary))]" data-clarity-mask="true">
          {name ? `${position} · ${name}` : position}
        </p>
        <Button variant="secondary" className="h-11 w-11 p-0" disabled={i === samples.length - 1} onClick={() => setAt(i + 1)} aria-label={k('next')}>
          <ChevronRight aria-hidden="true" className="h-4 w-4" />
        </Button>
      </div>
      <Paper
        label={label}
        number={k('newNumber')}
        who={name ? k('for', { name, grade: gradeLabel(s.grade) }) : gradeLabel(s.grade)}
        lines={s.lines.map((l, x) => ({ key: `${x}-${l.name}`, name: l.name, amount: l.total, note: l.discount > 0 ? k('less', { amount: l.discount }) : undefined }))}
        total={s.total}
        earlier={null}
        due={due}
        checking={checking}
        money={money}
      />
    </div>
  )
}
