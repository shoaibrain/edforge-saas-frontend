import { useId } from 'react'
import { useTranslation } from '@edforge/i18n'
import { Moon } from 'lucide-react'

export interface PreviewNote {
  id: string
  title: string
}

export interface LockScreenPreviewProps {
  device: 'phone' | 'ipad' | 'desktop'
  date: string
  time: string
  notes: PreviewNote[]
  /** Set while nothing from EdForge would show on this device. */
  silent?: boolean
  /** The time quiet hours end, while they are running. */
  quietUntil?: string
  /** Categories switched off that have a note to hide. */
  hidden: string[]
}

const CARD = 'rounded-2xl bg-[rgb(var(--background-secondary))]'

export function LockScreenPreview({ device, date, time, notes, silent, quietUntil, hidden }: LockScreenPreviewProps) {
  const { t, i18n } = useTranslation('settings')
  const headingId = useId()
  const desktop = device === 'desktop'
  const shown = notes.slice(0, device === 'phone' ? 2 : 3)
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h2 id={headingId} className="m-0 px-1 text-lg font-semibold leading-7">
        {t(`notificationSettings.preview.${device}`)}
      </h2>
      <div role="img" aria-label={t(`notificationSettings.preview.label.${device}`)} className="flex flex-col gap-2 rounded-3xl bg-[rgb(var(--background-tertiary))] p-3">
        {desktop ? (
          <p className="m-0 text-end text-xs text-[rgb(var(--text-secondary))]">
            {date} · {time}
          </p>
        ) : (
          <p className="m-0 flex flex-col items-center py-2">
            <span className="text-sm text-[rgb(var(--text-secondary))]">{date}</span>
            <span className="ef-display text-5xl font-semibold leading-none tabular-nums">{time}</span>
          </p>
        )}
        {silent ? (
          <p className="m-0 px-3 py-4 text-center text-sm text-[rgb(var(--text-secondary))]">{t('notificationSettings.preview.silent')}</p>
        ) : quietUntil ? (
          <>
            <p className={`m-0 flex items-center justify-center gap-2 px-3 py-3 text-sm font-semibold ${CARD}`}>
              <Moon aria-hidden="true" className="h-4 w-4" />
              {t('notificationSettings.quietUntil', { time: quietUntil })}
            </p>
            <p className="m-0 px-3 py-2 text-center text-sm text-[rgb(var(--text-secondary))]">{t('notificationSettings.preview.later', { time: quietUntil })}</p>
          </>
        ) : (
          shown.map((n) => (
            <p key={n.id} className={`m-0 flex flex-col px-3 py-2 ${CARD}`}>
              <span className="text-xs text-[rgb(var(--text-secondary))]">EdForge</span>
              <span className="text-sm font-semibold leading-5">{n.title}</span>
            </p>
          ))
        )}
      </div>
      {!silent && !quietUntil && hidden.length > 0 && (
        <p className="m-0 px-1 text-sm text-[rgb(var(--text-secondary))]">
          {t('notificationSettings.preview.hidden', { count: hidden.length, names: new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(hidden) })}
        </p>
      )}
      <p className="m-0 px-1 text-sm text-[rgb(var(--text-secondary))]">
        <b className="font-semibold text-[rgb(var(--text-primary))]">{t('notificationSettings.preview.titlesOnly')}</b> {t('notificationSettings.preview.behindSignIn')}
      </p>
    </section>
  )
}
