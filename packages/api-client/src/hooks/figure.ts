/**
 * A count as a screen may say it. Zero is said only when the server counted
 * and found none; a count nobody could read, a switch that is off and
 * attendance nobody has taken each say so themselves.
 */
export type Figure =
  | { state: 'known'; value: number; /** Some of it could not be read, so the true count may be higher. */ partial?: true }
  | { state: 'loading' }
  /** Nothing to show: the school doesn't use this, or this person may not see it. */
  | { state: 'off' }
  /** Today's attendance hasn't been taken, or today isn't a school day. */
  | { state: 'not-taken' }
  | { state: 'unavailable' }

export const known = (value: number, partial = false): Figure => (partial ? { state: 'known', value, partial: true } : { state: 'known', value })
export const LOADING: Figure = Object.freeze({ state: 'loading' })
export const OFF: Figure = Object.freeze({ state: 'off' })
export const NOT_TAKEN: Figure = Object.freeze({ state: 'not-taken' })
export const UNAVAILABLE: Figure = Object.freeze({ state: 'unavailable' })

/** The number, or undefined when there is none to say. */
export const figureValue = (figure: Figure): number | undefined => (figure.state === 'known' ? figure.value : undefined)

interface QueryLike<T> {
  data: T | undefined
  error: unknown
}

/** A query's figure: the last good answer while there is one, even if a refresh then fails. */
export function figureOf<T>(query: QueryLike<T>, count: (data: T) => Figure): Figure {
  if (query.data !== undefined) return count(query.data)
  return query.error ? UNAVAILABLE : LOADING
}
