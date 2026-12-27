import { forwardRef } from 'react'
import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { boxOf } from './kinds'
import { Details, type DetailsProps } from './Details'
import { spoken } from './spoken'
import { Preview, type PreviewProps } from './Preview'

export interface TileProps extends PreviewProps, DetailsProps {
  /** Opens the document. */
  onOpen?(e: React.MouseEvent<HTMLButtonElement>): void
  /** Adds one where there is nothing yet (the add mark shows on a blank tile). */
  onAdd?(): void
  /** The one that is open beside it. */
  current?: boolean
  /** Shown, but not a control (a place in an empty page that is only an example). */
  still?: boolean
  /** The shelf's line every tile stands on, so tiles of different shapes stand level. */
  stand?: number
  /** The tile's least width, so a short caption still has room. */
  min?: number
  /** Left out by a find, as the kit hides a tile. */
  hidden?: boolean
  /** Names the place for a drop (useDrop's places carry data-doc). */
  doc?: string
  /** Files held over the page will land here. */
  aim?: boolean
  className?: string
}

/** Preview, Details and Status standing on a shelf. The whole tile is the control. */
export const Tile = forwardRef<HTMLButtonElement, TileProps>(function Tile(
  { onOpen, onAdd, current, still, stand, min = 0, hidden, doc, aim, className, name, line, status, ...preview },
  ref,
) {
  const { t } = useTranslation('common')
  const blank = preview.face.is === 'blank' && !still
  const b = boxOf(preview.kind, preview.size)
  const said = spoken({ name, line, status })
  return (
    <button
      ref={ref}
      type="button"
      className={`ed-doc${blank ? ' is-blank' : ''}${aim ? ' ed-aim' : ''}${className ? ` ${className}` : ''}`}
      data-kind={preview.kind}
      data-doc={doc}
      style={{ width: Math.max(b.w, min) }}
      aria-current={current ? 'true' : undefined}
      disabled={still}
      hidden={hidden}
      aria-label={blank ? t('papers.addLabel', { what: said }) : said}
      onClick={blank ? onAdd : onOpen}
    >
      <span className="ed-stand" style={{ height: stand ?? b.h }}>
        <span className="ed-on">
          <Preview {...preview} />
          {blank ? (
            <span className="ed-plus">
              <Plus className="ef-ico" aria-hidden="true" />
            </span>
          ) : null}
        </span>
      </span>
      <Details name={name} line={line} status={status} />
    </button>
  )
})
