import { ApiError, errorMessage } from '../api/client'
import type { CycleStep, TaskApi } from '../types'
import { browserStorage } from './db'
import { DemoServer, HttpError } from './server'

let server: DemoServer | undefined

// Resolves and rejects exactly like the HTTP client, so callers can't tell the difference.
async function call<T>(handler: (server: DemoServer) => T): Promise<T> {
  server ??= new DemoServer(browserStorage())
  try {
    return handler(server)
  } catch (error) {
    if (!(error instanceof HttpError)) throw error
    const cycle = (error.body.cycle as CycleStep[] | undefined) ?? null
    throw new ApiError(error.status, errorMessage(error.status, error.body), cycle)
  }
}

export const demoApi: TaskApi = {
  list: () => call((s) => s.list()),
  create: (input) => call((s) => s.create(input)),
  update: (id, patch) => call((s) => s.update(id, patch)),
  remove: (id) => call((s) => s.destroy(id)),
  addDependency: (id, dependsOnId) =>
    call((s) => s.addDependency(id, { depends_on_id: dependsOnId })),
  removeDependency: (id, dependsOnId) => call((s) => s.removeDependency(id, dependsOnId)),
}

export const resetDemoData = () => call((s) => s.reset())
