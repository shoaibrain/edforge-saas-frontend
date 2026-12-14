import { useTranslation } from '@edforge/i18n'
import { cn } from '@edforge/ui'
import { Callout } from '../people-ui/kit'
import type { OpenClassSection } from '../../lib/staff-lifecycle'

export type OpenClassesPrompt =
  | { kind: 'confirm'; sections: OpenClassSection[] }
  | { kind: 'unknown' }

const ACTION_BTN = 'inline-flex h-8 items-center rounded-lg px-3 text-xs font-semibold disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'

export function OpenClassesCallout({
  prompt,
  name,
  schoolMap,
  busy,
  onConfirm,
  onRetry,
  onCancel,
}: {
  prompt: OpenClassesPrompt | null
  name: string
  schoolMap: Map<string, string>
  busy?: boolean
  onConfirm: () => void
  onRetry: () => void
  onCancel: () => void
}) {
  const { t } = useTranslation('people')
  if (!prompt) return null

  if (prompt.kind === 'unknown') {
    return (
      <Callout tone="warning">
        <div className="flex flex-col gap-2">
          <p className="m-0">{t('lifecycle.openClasses.unknownBody')}</p>
          <div>
            <button
              type="button"
              disabled={busy}
              onClick={onRetry}
              className={cn(ACTION_BTN, 'border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]')}
            >
              {t('lifecycle.openClasses.retry')}
            </button>
          </div>
        </div>
      </Callout>
    )
  }

  const bySchool = new Map<string, string[]>()
  for (const s of prompt.sections) {
    const list = bySchool.get(s.schoolId) ?? []
    list.push(s.name)
    bySchool.set(s.schoolId, list)
  }

  return (
    <Callout tone="warning">
      <div className="flex flex-col gap-2">
        <p className="m-0">{t('lifecycle.openClasses.confirmBody', { name, count: prompt.sections.length })}</p>
        {bySchool.size > 0 && (
          <ul className="m-0 list-disc space-y-0.5 pl-4">
            {[...bySchool.entries()].map(([schoolId, names]) => (
              <li key={schoolId}>
                <span className="font-semibold">{schoolMap.get(schoolId) ?? t('lifecycle.otherSchool')}:</span>{' '}
                {names.join(', ')}
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-2 pt-0.5">
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={cn(ACTION_BTN, 'bg-[rgb(var(--action-danger-bg))] text-[rgb(var(--action-danger-fg))] hover:brightness-95')}
          >
            {t('lifecycle.openClasses.confirmAction')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className={cn(ACTION_BTN, 'border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]')}
          >
            {t('actions.cancel')}
          </button>
        </div>
      </div>
    </Callout>
  )
}
