/**
 * The Standards tab (/curriculum?tab=standards) before the backend can hold
 * learning standards: what the tab will show once the school's curriculum
 * framework is imported, and an Import button that says it waits on the
 * backend (edforge#1255).
 */
import { BookCheck, ClipboardCheck, Link2, ShieldCheck, Upload } from 'lucide-react'
import { Button, cn } from '@edforge/ui'
import { useResourcePermissions } from '@edforge/abac'
import { useAcademicsI18n } from '../../../lib/i18n'
import { backendPending } from '../../../lib/backend-pending'

const PREVIEW = [
  { key: 'outcomes', icon: BookCheck, cls: 'bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]' },
  { key: 'aligned', icon: Link2, cls: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]' },
  { key: 'assessed', icon: ClipboardCheck, cls: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]' },
] as const

const STEPS = ['import', 'align', 'tag'] as const

export function StandardsTab() {
  const { t } = useAcademicsI18n()
  const perms = useResourcePermissions('courses')
  const importFramework = () =>
    backendPending(t('school.curriculum.standards.import'), ['GET /academics/learning-standards (edforge#1255)'], { everyClick: true })

  return (
    <div className="flex flex-col gap-4">
      <section aria-labelledby="standards-title" className="flex flex-col items-start gap-4 rounded-2xl bg-[rgb(var(--background-secondary))] p-6 sm:flex-row sm:items-center">
        <span className="grid h-14 w-14 flex-none place-items-center rounded-2xl bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]" aria-hidden="true">
          <ShieldCheck className="h-7 w-7" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 id="standards-title" className="text-lg font-bold text-[rgb(var(--text-primary))]">{t('school.curriculum.standards.title')}</h2>
          <p className="max-w-2xl text-sm text-[rgb(var(--text-secondary))]">{t('school.curriculum.standards.body')}</p>
        </div>
        {perms.create && (
          <Button onClick={importFramework}>
            <Upload className="h-4 w-4" aria-hidden="true" />
            {t('school.curriculum.standards.import')}
          </Button>
        )}
      </section>

      <div role="list" aria-label={t('school.curriculum.standards.previewLabel')} className="grid grid-cols-1 gap-3.5 lg:grid-cols-3">
        {PREVIEW.map(({ key, icon: Icon, cls }) => (
          <div key={key} role="listitem" className="flex flex-col gap-2.5 rounded-2xl border border-dashed border-[rgb(var(--border-primary)/0.5)] bg-[rgb(var(--background-secondary))] p-5">
            <span className="flex items-center gap-2.5">
              <span className={cn('grid h-9 w-9 place-items-center rounded-xl', cls)} aria-hidden="true">
                <Icon className="h-4.5 w-4.5" />
              </span>
              <b className="font-semibold text-[rgb(var(--text-primary))]">{t(`school.curriculum.standards.preview.${key}.title`)}</b>
            </span>
            <p className="text-sm text-[rgb(var(--text-secondary))]">{t(`school.curriculum.standards.preview.${key}.body`)}</p>
          </div>
        ))}
      </div>

      <section aria-labelledby="standards-how" className="flex flex-col gap-3 rounded-2xl bg-[rgb(var(--background-secondary))] p-5">
        <h3 id="standards-how" className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('school.curriculum.standards.howTitle')}</h3>
        <ol className="flex flex-col gap-2.5">
          {STEPS.map((key, i) => (
            <li key={key} className="flex items-start gap-3 text-sm text-[rgb(var(--text-primary))]">
              <span className="grid h-6 w-6 flex-none place-items-center rounded-full bg-[rgb(var(--crayon-violet-soft))] text-xs font-bold text-[rgb(var(--crayon-violet-ink))]" aria-hidden="true">
                {i + 1}
              </span>
              <span>
                <b className="font-semibold">{t(`school.curriculum.standards.how.${key}.title`)}</b> {t(`school.curriculum.standards.how.${key}.body`)}
              </span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}
