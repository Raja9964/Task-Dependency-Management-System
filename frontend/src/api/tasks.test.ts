import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

async function loadApi(demo: boolean) {
  vi.stubEnv('VITE_DEMO', demo ? 'true' : '')
  vi.resetModules()
  const [{ tasksApi }, { ApiError }] = await Promise.all([import('./tasks'), import('./client')])
  return { api: tasksApi, ApiError }
}

beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('[]', { status: 200 })))
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('tasksApi', () => {
  it('calls the REST API by default', async () => {
    const { api } = await loadApi(false)
    await api.list()
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/tasks\/$/), expect.anything())
  })

  it('runs in the browser with sample data in demo mode', async () => {
    const { api } = await loadApi(true)

    const tasks = await api.list()
    const created = await api.create({
      title: 'Profile sources',
      description: '',
      status: 'pending',
    })

    expect(tasks).toHaveLength(12)
    expect((await api.list()).at(-1)).toEqual(created)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('rejects with the same errors as the REST API in demo mode', async () => {
    const { api, ApiError } = await loadApi(true)
    const statusOf = (promise: Promise<unknown>) =>
      promise.then(
        () => null,
        (error: unknown) => (error instanceof ApiError ? error.status : error),
      )

    const cycle = await api.addDependency(5, 11).catch((error: unknown) => error)

    expect(cycle).toBeInstanceOf(ApiError)
    expect(cycle).toMatchObject({ status: 400, message: expect.stringContaining('cycle') })
    expect((cycle as InstanceType<typeof ApiError>).cycle?.map((s) => s.id)).toEqual([5, 11, 8, 5])
    expect(await statusOf(api.update(10, { status: 'completed' }))).toBe(400)
    expect(await statusOf(api.addDependency(3, 1))).toBe(409)
    expect(await statusOf(api.removeDependency(1, 2))).toBe(404)
  })
})
