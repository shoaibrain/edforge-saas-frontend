/**
 * The walk from the setup list's "Needs your attention" through the classes a
 * problem touches (#1068): `?focus=teachers|week` opens the edit page with
 * that step in view, `&queue=<id>,<id>` lists every class to visit in order.
 * The page says "Class 2 of 7"; each save opens the next one, and the last
 * returns to the setup list. Nothing is changed for the school: the admin
 * decides on each page.
 */
export type GuideFocus = 'teachers' | 'week'

export interface ClassroomGuideSearch {
  focus?: GuideFocus
  queue?: string
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function parseClassroomGuide(search: Record<string, unknown>): ClassroomGuideSearch {
  const out: ClassroomGuideSearch = {}
  if (search.focus === 'teachers' || search.focus === 'week') out.focus = search.focus
  if (typeof search.queue === 'string') {
    const ids = search.queue.split(',').filter((id) => UUID.test(id)).slice(0, 100)
    if (ids.length > 1) out.queue = ids.join(',')
  }
  return out
}

export interface ClassroomGuide {
  focus?: GuideFocus
  /** 1-based place of this class in the walk, and the walk's length; absent outside a walk. */
  position?: { at: number; of: number }
  /** The class to open after this one is saved or skipped; absent on the last. */
  next?: string
  queue?: string
}

export function classroomGuide(search: ClassroomGuideSearch, sectionId: string): ClassroomGuide | undefined {
  if (!search.focus && !search.queue) return undefined
  const ids = search.queue?.split(',') ?? []
  const i = ids.indexOf(sectionId)
  if (i < 0) return { focus: search.focus }
  return { focus: search.focus, position: { at: i + 1, of: ids.length }, next: ids[i + 1], queue: search.queue }
}
