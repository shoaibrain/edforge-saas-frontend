import { describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from '@tanstack/react-router'
import { router as academicsRouter } from '../router'

async function land(path: string) {
  const router = createRouter({
    routeTree: academicsRouter.routeTree,
    basepath: '/academics',
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  await router.load()
  return { pathname: router.history.location.pathname, search: router.state.location.search }
}

describe('academics legacy route redirects', () => {
  it('sends the old student profiles placeholder to the Students page', async () => {
    const location = await land('/academics/students/profiles')
    expect(location.pathname).toBe('/academics/students')
  })

  it('sends the old section roster page to the classroom People tab', async () => {
    const location = await land('/academics/sections/section-1/roster')
    expect(location.pathname).toBe('/academics/classrooms/section-1')
    expect(location.search).toMatchObject({ tab: 'people' })
  })

  it('sends the old bulk rostering page to Classrooms', async () => {
    const location = await land('/academics/rostering')
    expect(location.pathname).toBe('/academics/classrooms')
  })
})
