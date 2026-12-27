import { useCallback, useState } from 'react'
import type { LayerId } from '../engine'

export interface CalendarFilters {
  /** Layers turned off, for the engine's `hidden`. */
  hidden: ReadonlySet<LayerId>
  find: string
  setFind: (find: string) => void
  /** Hides a layer, or shows it again. */
  toggle: (layer: LayerId) => void
  /** Shows one layer alone; asked again for the one that stands alone, shows them all. */
  alone: (layer: LayerId, all: readonly LayerId[]) => void
}

export function useCalendarFilters(initial: Iterable<LayerId> = []): CalendarFilters {
  const [hidden, setHidden] = useState<ReadonlySet<LayerId>>(() => new Set(initial))
  const [find, setFind] = useState('')
  const toggle = useCallback((layer: LayerId) => {
    setHidden((was) => {
      const next = new Set(was)
      if (!next.delete(layer)) next.add(layer)
      return next
    })
  }, [])
  const alone = useCallback((layer: LayerId, all: readonly LayerId[]) => {
    setHidden((was) => {
      const others = all.filter((each) => each !== layer)
      return !was.has(layer) && others.every((each) => was.has(each)) ? new Set() : new Set(others)
    })
  }, [])
  return { hidden, find, setFind, toggle, alone }
}
