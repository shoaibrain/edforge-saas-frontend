import { Avatar, Button, Checkbox, Drawer, cn } from '@edforge/ui'
import { ID_CARDS_MAX } from '@aibrains/shared-types'
import { Printer } from 'lucide-react'
import { useAcademicsI18n } from '../../../lib/i18n'
import type { CardStudent } from './useIdCards'

export interface ChooseStudentsProps {
  open: boolean
  onClose: () => void
  students: readonly CardStudent[]
  chosen: ReadonlySet<string>
  onChange: (next: ReadonlySet<string>) => void
  /** "5 cards" and "5 cards on 1 sheet". */
  cardsText: string
  summary: string
  /** Why the chosen cards can't be printed now. */
  blocked?: string
  busy: boolean
  onPrint: () => void
}

export function ChooseStudents({ open, onClose, students, chosen, onChange, cardsText, summary, blocked, busy, onPrint }: ChooseStudentsProps) {
  const { t, formatNumber } = useAcademicsI18n()
  const toggle = (id: string) => {
    const next = new Set(chosen)
    if (!next.delete(id)) next.add(id)
    onChange(next)
  }
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={t('idCards.choose.title')}
      presentation="auto"
      closeLabel={t('common:close')}
      footer={
        <div className="flex w-full flex-col gap-3">
          <p className="m-0 text-sm leading-5 text-text-secondary">
            {blocked ??
              summary.split(cardsText).map((part, i) => (
                <span key={i}>
                  {i > 0 && <b className="font-semibold text-text-primary">{cardsText}</b>}
                  {part}
                </span>
              ))}
          </p>
          <Button size="lg" className="w-full" onClick={onPrint} disabled={!!blocked || chosen.size === 0 || busy}>
            <Printer className="h-4 w-4" aria-hidden="true" />
            {t('idCards.choose.print', { count: chosen.size, n: formatNumber(chosen.size) })}
          </Button>
        </div>
      }
    >
      <p className="mt-0 mb-3 text-sm leading-5 text-text-secondary">{t('idCards.choose.help', { max: formatNumber(ID_CARDS_MAX) })}</p>
      <ul className="m-0 list-none overflow-hidden rounded-[var(--radius-md)] bg-background-secondary p-0">
        {students.map((s) => (
          <li key={s.id}>
            <label
              className={cn('flex min-h-12 cursor-pointer items-center gap-3 px-4 py-2', chosen.has(s.id) && 'bg-[rgb(var(--tint-soft))]')}
              data-clarity-mask="true"
            >
              <Checkbox checked={chosen.has(s.id)} onChange={() => toggle(s.id)} aria-label={s.name} />
              <Avatar personKind="student" personId={s.id} name={s.name} size="sm" decorative />
              <span className="min-w-0 flex-1">
                <span className="block text-phone-subhead leading-5.5 font-medium text-text-primary">{s.name}</span>
                <span className="block text-phone-footnote leading-4.5 text-text-secondary">{s.number}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </Drawer>
  )
}
