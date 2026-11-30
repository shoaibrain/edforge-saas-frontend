/**
 * At most `max` tasks run at once; the rest wait their turn in order.
 *
 * The school tabs read rosters, grades and attendance once per classroom. Sent
 * all at once (~130 classrooms at pilot size, three reads each) they tripped
 * API Gateway's throttle, and the 429s also failed unrelated reads on the
 * same page (edforge#1599, P1-B). A task whose query was cancelled while it
 * waited gives up its turn without calling the API.
 */
export type RequestGate = <T>(task: () => Promise<T>, signal?: AbortSignal) => Promise<T>

export function createRequestGate(max: number): RequestGate {
  let active = 0
  const waiting: Array<() => void> = []

  const acquire = (): Promise<void> => {
    if (active < max) {
      active++
      return Promise.resolve()
    }
    return new Promise((resolve) => waiting.push(resolve))
  }
  const release = () => {
    const next = waiting.shift()
    if (next) next()
    else active--
  }

  return async (task, signal) => {
    await acquire()
    try {
      if (signal?.aborted) throw signal.reason ?? new DOMException('Aborted', 'AbortError')
      return await task()
    } finally {
      release()
    }
  }
}

/** Shared by every per-classroom read (school tabs, the teacher's Home roster count). */
export const perClassroomGate = createRequestGate(4)
