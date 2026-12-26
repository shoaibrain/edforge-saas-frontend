/**
 * The one sheet every editor shows when someone else saved the same values
 * after it was opened (design 2.0.15, state "conflict"). Closing it keeps what
 * was typed, unsaved. The caller supplies the words.
 */
import { Button } from './Button'
import { Drawer } from './Drawer'

export interface ConflictRow {
  label: string
  /** As saved now. */
  latest: string
  /** As typed here. */
  mine: string
  /** For a list: what each side adds or takes out. */
  latestNote?: string
  mineNote?: string
}

export interface SaveConflictText {
  title: string
  /** "Saved at 10:38 AM"; left out when the server doesn't say. */
  savedAt?: string
  body: string
  latest: string
  yours: string
  foot: string
  saveMine: string
  useLatest: string
  empty: string
}

export function SaveConflictSheet({
  rows,
  text,
  busy,
  onSaveMine,
  onUseLatest,
  onClose,
}: {
  rows: readonly ConflictRow[]
  text: SaveConflictText
  busy?: boolean
  onSaveMine: () => void
  onUseLatest: () => void
  onClose: () => void
}) {
  return (
    <Drawer
      open
      onClose={onClose}
      title={text.title}
      description={text.savedAt}
      presentation="auto"
      sheetHeight="auto"
      closeDisabled={busy}
      footer={
        <div className="flex flex-col gap-2">
          <Button type="button" variant="primary" className="min-h-12 w-full" onClick={onSaveMine} isLoading={busy}>
            {text.saveMine}
          </Button>
          <Button type="button" variant="secondary" className="min-h-12 w-full" onClick={onUseLatest} disabled={busy}>
            {text.useLatest}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="m-0 text-base text-[rgb(var(--text-primary))]">{text.body}</p>
        {rows.map((row) => (
          <section key={row.label} aria-label={row.label}>
            <h3 className="m-0 mb-1.5 text-sm font-semibold text-[rgb(var(--text-secondary))]">{row.label}</h3>
            <dl className="m-0 overflow-hidden rounded-xl bg-[rgb(var(--background-tertiary))]">
              {([[text.latest, row.latest, row.latestNote], [text.yours, row.mine, row.mineNote]] as const).map(([side, value, note]) => (
                <div key={side} className="flex min-h-11 items-center justify-between gap-4 border-b-[0.5px] border-[rgb(var(--border-primary)/0.3)] px-4 py-2.5 last:border-b-0">
                  <dt className="text-base text-[rgb(var(--text-primary))]">{side}</dt>
                  <dd className="m-0 text-end text-base text-[rgb(var(--text-primary))]">
                    {value || text.empty}
                    {note && <span className="block text-sm text-[rgb(var(--text-secondary))]">{note}</span>}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        <p className="m-0 px-4 text-sm text-[rgb(var(--text-secondary))]">{text.foot}</p>
      </div>
    </Drawer>
  )
}
