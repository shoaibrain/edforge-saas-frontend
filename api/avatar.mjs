import { respond } from './_avatar.mjs'

/** @param {Request} request */
export function GET(request) {
  return respond(request)
}

/** @param {Request} request */
export function HEAD(request) {
  return respond(request)
}
