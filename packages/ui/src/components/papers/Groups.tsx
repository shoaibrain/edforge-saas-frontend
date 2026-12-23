import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Details } from './Details'
import type { PreviewSize } from './kinds'
import { Row } from './Row'
import { List, Shelf } from './Shelf'
import { Tile } from './Tile'
import type { DocStatus, Face } from './types'

export interface GroupItem {
  id: string
  kind: string
  face: Face
  name: string
  line?: string
  end?: string
  status?: DocStatus
  count?: number
  loose?: boolean
}

export interface DocGroup {
  id: string
  /** A name EdForge already knows: who the papers came from, or a school year. */
  name: string
  note?: string
  /** A finished group: one line that opens it. */
  shut?: boolean
  items: GroupItem[]
}

export interface GroupsProps {
  groups: DocGroup[]
  size(kind: string): PreviewSize
  /** Past this many, an open group becomes a list. */
  max?: number
  /** The heading over the finished groups. */
  earlier: string
  onOpen?(item: GroupItem, group: DocGroup): void
  onOpenGroup?(group: DocGroup): void
}

/** Many documents under names EdForge knows. The current ones stand on shelves; long or finished groups are one line each. Nobody files anything. */
export function Groups({ groups, size, max = 12, earlier, onOpen, onOpenGroup }: GroupsProps) {
  const { t } = useTranslation('common')
  const open = groups.filter((g) => !g.shut)
  const shut = groups.filter((g) => g.shut)
  return (
    <>
      {open.map((g) => (
        <section key={g.id} className="ed-group">
          <h2>
            {g.name} <span>{g.items.length}</span>
          </h2>
          {g.items.length > max ? (
            <List>
              {g.items.map((x) => (
                <Row key={x.id} kind={x.kind} face={x.face} name={x.name} line={x.line} end={x.end} status={x.status} onOpen={() => onOpen?.(x, g)} />
              ))}
            </List>
          ) : (
            <Shelf>
              {g.items.map((x) => (
                <Tile key={x.id} kind={x.kind} face={x.face} size={size(x.kind)} count={x.count} loose={x.loose} name={x.name} line={x.line} status={x.status} onOpen={() => onOpen?.(x, g)} />
              ))}
            </Shelf>
          )}
        </section>
      ))}
      {shut.length ? (
        <section className="ed-group">
          <h2>{earlier}</h2>
          <List>
            {shut.map((g) => (
              <button key={g.id} type="button" className="ed-line" data-group={g.id} onClick={() => onOpenGroup?.(g)}>
                <Details name={g.name} line={g.note} />
                <span className="end">{t('papers.count', { count: g.items.length })}</span>
                <ChevronRight className="ef-ico" strokeWidth={1.75} aria-hidden="true" />
              </button>
            ))}
          </List>
        </section>
      ) : null}
    </>
  )
}

/** Many stacks, one line for each group (a grade), the group named once. */
export function Sets({ sets }: { sets: { id: string; name?: string; items: ReactNode }[] }) {
  return (
    <div className="ed-sets">
      {sets.map((x) => (
        <section key={x.id}>
          {x.name ? <h3>{x.name}</h3> : null}
          <Shelf>{x.items}</Shelf>
        </section>
      ))}
    </div>
  )
}

/** A page that has none yet: a sentence and the real places, in outline, where they will stand. Never a picture in the middle. */
export function Empty({ title, text, places, action }: { title: string; text: string; places?: ReactNode; action?: ReactNode }) {
  return (
    <div className="ed-empty">
      <h2>{title}</h2>
      <p>{text}</p>
      {places ? <Shelf>{places}</Shelf> : null}
      {action}
    </div>
  )
}
