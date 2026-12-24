/**
 * Display (A-15): how EdForge looks on this device, the second view of the account menu and sheet. Appearance,
 * Contrast and Glass are each a radio group of named previews in the real colours; one tap changes the whole app and
 * the words update. Automatic follows the device and is where everyone starts. A device that asks for less
 * transparency, or more contrast, keeps the bars and the dock solid, and Glass says so.
 */
import type { ReactNode } from 'react'
import { useTranslation } from '@edforge/i18n'
import { useThemeStore, type Contrast, type Glass, type Theme } from '../../../stores/theme.store'
import { useDisplayState } from './display-state'
import './display.css'

interface Tile<T extends string> {
  id: T
  label: string
  preview: ReactNode
  on: boolean
  off?: boolean
}

function Lines() {
  return <i />
}

const PREVIEW: Record<string, ReactNode> = {
  auto: (
    <span className="pv pv-split" aria-hidden="true">
      <span className="ef-look-light">
        <Lines />
      </span>
      <span className="ef-look-dark">
        <Lines />
      </span>
    </span>
  ),
  light: (
    <span className="pv ef-look-light" aria-hidden="true">
      <Lines />
    </span>
  ),
  dark: (
    <span className="pv ef-look-dark" aria-hidden="true">
      <Lines />
    </span>
  ),
  'c-auto': (
    <span className="pv pv-c pv-split" aria-hidden="true">
      <span>
        <b className="lo">Aa</b>
      </span>
      <span>
        <b className="hi">Aa</b>
      </span>
    </span>
  ),
  'c-std': (
    <span className="pv pv-c" aria-hidden="true">
      <b className="lo">Aa</b>
    </span>
  ),
  'c-more': (
    <span className="pv pv-c pv-more" aria-hidden="true">
      <b className="hi">Aa</b>
    </span>
  ),
}

function glassPreview(kind: Glass): ReactNode {
  return (
    <span className={`pv pv-g pv-${kind}`} aria-hidden="true">
      <i className="ln" />
      <i className="ln b" />
      <span className="pane" />
    </span>
  )
}

function ChoiceSet<T extends string>({ label, tiles, note, onPick }: { label: string; tiles: Tile<T>[]; note?: string; onPick: (id: T) => void }) {
  return (
    <div className="am-set" role="radiogroup" aria-label={label}>
      <p className="am-gh">{label}</p>
      <div className="am-tiles">
        {tiles.map((tile) => (
          <button
            key={tile.id}
            type="button"
            role="radio"
            aria-checked={tile.on}
            aria-disabled={tile.off || undefined}
            className={tile.on ? 'am-tile on' : 'am-tile'}
            onClick={() => !tile.off && !tile.on && onPick(tile.id)}
          >
            {tile.preview}
            <span className="am-tn">{tile.label}</span>
          </button>
        ))}
      </div>
      {note && <p className="am-note">{note}</p>}
    </div>
  )
}

/** `end`: what the built app keeps after Display, the Language row (account.md, LG-1). */
export function DisplayView({ end }: { end?: ReactNode }) {
  const { t } = useTranslation('nav')
  const setTheme = useThemeStore((s) => s.setTheme)
  const setContrast = useThemeStore((s) => s.setContrast)
  const setGlass = useThemeStore((s) => s.setGlass)
  const d = useDisplayState()
  return (
    <div className="am-dview">
      <ChoiceSet<Theme>
        label={t('appearance')}
        onPick={setTheme}
        note={d.theme === 'system' ? t(d.dark ? 'account.display.followsDark' : 'account.display.followsLight') : undefined}
        tiles={[
          { id: 'system', label: t('account.automatic'), preview: PREVIEW.auto, on: d.theme === 'system' },
          { id: 'light', label: t('account.light'), preview: PREVIEW.light, on: d.theme === 'light' },
          { id: 'dark', label: t('account.dark'), preview: PREVIEW.dark, on: d.theme === 'dark' },
        ]}
      />
      <ChoiceSet<Contrast>
        label={t('account.contrast')}
        onPick={setContrast}
        tiles={[
          { id: 'system', label: t('account.automatic'), preview: PREVIEW['c-auto'], on: d.contrast === 'system' },
          { id: 'standard', label: t('account.standard'), preview: PREVIEW['c-std'], on: d.contrast === 'standard' },
          { id: 'more', label: t('account.more'), preview: PREVIEW['c-more'], on: d.contrast === 'more' },
        ]}
      />
      <ChoiceSet<Glass>
        label={t('account.display.glass')}
        onPick={setGlass}
        note={t(d.reduceTransparency ? 'account.display.glassReduced' : d.moreContrast ? 'account.display.glassMoreContrast' : 'account.display.glassNote')}
        tiles={[
          { id: 'clear', label: t('account.display.clear'), preview: glassPreview('clear'), on: !d.locked && d.glass === 'clear', off: d.locked },
          { id: 'tinted', label: t('account.display.tinted'), preview: glassPreview('tinted'), on: !d.locked && d.glass === 'tinted', off: d.locked },
          { id: 'solid', label: t('account.display.solid'), preview: glassPreview('solid'), on: d.locked || d.glass === 'solid' },
        ]}
      />
      <p className="am-saved">{t('account.saved')}</p>
      {end}
    </div>
  )
}
