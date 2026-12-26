import '@testing-library/jest-dom'
import { bundleAllNamespaces } from '@edforge/i18n'
import { I18N_RESOURCES } from '@edforge/i18n/resources'
import { server } from './mocks/server'
import { schoolProblem } from './mocks/school-check'

// The app fetches module namespaces on demand; tests keep every namespace
// bundled so initI18n() stays synchronous and complete.
bundleAllNamespaces(I18N_RESOURCES)

if (typeof window !== 'undefined' && !window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  })
}

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class TestResizeObserver {
    observe() {
      return undefined
    }

    unobserve() {
      return undefined
    }

    disconnect() {
      return undefined
    }
  }

  Object.defineProperty(window, 'ResizeObserver', {
    writable: true,
    value: TestResizeObserver,
  })
  Object.defineProperty(globalThis, 'ResizeObserver', {
    writable: true,
    value: TestResizeObserver,
  })
}

// Start MSW server before all tests
beforeAll(() => server.listen({ onUnhandledRequest: 'bypass' }))

// Reset handlers between tests so per-test overrides don't leak
afterEach(() => server.resetHandlers())

// A request still open when the file ends would answer after its window is gone; wait it out.
const inFlight = new Set<string>()
server.events.on('request:start', ({ requestId }) => inFlight.add(requestId))
server.events.on('response:mocked', ({ requestId }) => inFlight.delete(requestId))
server.events.on('response:bypass', ({ requestId }) => inFlight.delete(requestId))
server.events.on('unhandledException', ({ requestId }) => inFlight.delete(requestId))

afterAll(async () => {
  for (let waited = 0; inFlight.size && waited < 2000; waited += 10) {
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  await new Promise((resolve) => setTimeout(resolve, 0))
  server.close()
})

/** Still sent without a school. Only ever shorter: delete a line with its fix (#2220). */
const KNOWN_WITHOUT_SCHOOL = ['PATCH /academics/students/:id']

// A request the server would refuse for naming no school fails the test that sent it (mocks/school-check.ts).
const schoolReads: Promise<void>[] = []
const schoolProblems: string[] = []
server.events.on('request:start', ({ request }) => {
  schoolReads.push((async () => {
    const body: unknown = await request.clone().json().catch(() => undefined)
    const found = schoolProblem(request.method, request.url, body)
    if (found && !KNOWN_WITHOUT_SCHOOL.includes(found.route)) schoolProblems.push(`${found.route}: ${found.why} (${request.url})`)
  })())
})
afterEach(async () => {
  await Promise.all(schoolReads.splice(0))
  const found = schoolProblems.splice(0)
  if (found.length) throw new Error(`The server would refuse this request:\n${found.join('\n')}`)
})
