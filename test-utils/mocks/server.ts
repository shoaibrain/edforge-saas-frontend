/**
 * MSW Server Setup
 *
 * Configures the MSW server for Node.js (Vitest) test environment.
 * Import and use in test-utils/setup.ts for global API mocking.
 *
 * Per-test overrides:
 *   import { server } from '../mocks/server'
 *   server.use(http.get('/api/...', () => HttpResponse.json({ ... })))
 */

import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { handlers } from './handlers'

/**
 * A request no handler answers fails at once as a network error, as it would on a host with no
 * API. Bypassed to the real network it stayed open past its test file, and its late XHR events
 * threw `ProgressEvent is not defined` into whichever file ran next in the same worker.
 */
const noApi = http.all('*', () => HttpResponse.error())

export const server = setupServer(...handlers, noApi)
