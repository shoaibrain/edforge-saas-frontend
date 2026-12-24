import { useTranslation } from 'react-i18next'
import { Tile } from './Tile'

/** The new outline that stands first on the shelf while files are held over the page: where they will be. */
export function DropSpot({ count, aimed, h }: { count: number; aimed: boolean; h: number }) {
  const { t } = useTranslation('common')
  return (
    <Tile
      kind="other"
      face={{ is: 'blank' }}
      size={{ h }}
      still
      arrive
      aim={aimed}
      className="ed-spot"
      name={t('papers.send.dropToAdd')}
      line={t('papers.send.files', { count })}
    />
  )
}
