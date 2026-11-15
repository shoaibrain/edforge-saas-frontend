import { respond } from './_avatar.js'

export function GET(request: Request): Response {
  return respond(request)
}

export function HEAD(request: Request): Response {
  return respond(request)
}
