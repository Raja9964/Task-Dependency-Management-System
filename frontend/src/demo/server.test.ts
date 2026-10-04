// Mirrors backend/tasks/tests/test_api.py and test_seed_demo.py.
import { beforeEach, describe, expect, it } from 'vitest'
import type { Task, TaskStatus } from '../types'
import { type KeyValueStorage, emptyDb, memoryStorage, writeDb } from './db'
import { DemoServer, HttpError } from './server'

let storage: KeyValueStorage
let server: DemoServer

beforeEach(() => {
  storage = memoryStorage()
  writeDb(storage, emptyDb())
  server = new DemoServer(storage)
})

const makeTask = (title: string, status: TaskStatus = 'pending') => server.create({ title, status })

const addDependency = (task: Task, dependsOn: Task) =>
  server.addDependency(task.id, { depends_on_id: dependsOn.id })

const fetchTask = (task: Task) => server.retrieve(task.id)

function httpError(fn: () => unknown): HttpError {
  try {
    fn()
  } catch (error) {
    if (error instanceof HttpError) return error
    throw error
  }
  throw new Error('Expected an HttpError')
}

describe('tasks', () => {
  it('lists tasks with dependency ids', () => {
    const [a, b, c] = [makeTask('A'), makeTask('B'), makeTask('C')]
    addDependency(c, a)
    addDependency(c, b)

    const byTitle = Object.fromEntries(server.list().map((t) => [t.title, t]))
    expect(byTitle.C.dependencies).toEqual([a.id, b.id])
    expect(byTitle.A.dependents).toEqual([c.id])
    expect(byTitle.C.status).toBe('blocked')
  })

  it('creates a task', () => {
    const task = server.create({ title: 'Write docs', description: 'README' })
    expect(task).toMatchObject({ title: 'Write docs', status: 'pending', dependencies: [] })
    expect(server.list().map((t) => t.title)).toEqual(['Write docs'])
  })

  it('requires a title', () => {
    const error = httpError(() => server.create({ title: '  ' }))
    expect(error.status).toBe(400)
    expect(error.body).toHaveProperty('title')
  })

  it.each(['done', 'blocked'])('rejects %s as a new status', (status) => {
    const error = httpError(() => server.create({ title: 'X', status }))
    expect(error.status).toBe(400)
    expect(error.body).toHaveProperty('status')
  })

  it('retrieves a task', () => {
    const task = makeTask('A')
    expect(server.retrieve(task.id).title).toBe('A')
  })

  it.each([999, 'abc'])('returns 404 for task id %s', (id) => {
    expect(httpError(() => server.retrieve(id)).status).toBe(404)
    expect(httpError(() => server.update(id, {})).status).toBe(404)
    expect(httpError(() => server.destroy(id)).status).toBe(404)
  })

  it('replaces fields on a full update', () => {
    const task = makeTask('Old')
    server.update(task.id, { title: 'New', description: 'Updated', status: 'in_progress' }, false)
    expect(fetchTask(task)).toMatchObject({
      title: 'New',
      description: 'Updated',
      status: 'in_progress',
    })
  })

  it('requires a title on a full update', () => {
    const task = makeTask('Old')
    expect(httpError(() => server.update(task.id, { description: 'x' }, false)).status).toBe(400)
  })

  it('unblocks dependents when a task is completed', () => {
    const [a, b] = [makeTask('A'), makeTask('B')]
    addDependency(b, a)

    server.update(a.id, { status: 'completed' })

    expect(fetchTask(b).status).toBe('pending')
  })

  it('refuses to complete a task with unfinished dependencies', () => {
    const [a, b] = [makeTask('Migrate schema'), makeTask('Deploy')]
    addDependency(b, a)

    const error = httpError(() => server.update(b.id, { status: 'completed' }))

    expect(error.status).toBe(400)
    expect(error.body.status).toEqual(['Finish these dependencies first: Migrate schema.'])
  })

  it('returns the re-derived status when a task is reopened', () => {
    const [a, b] = [makeTask('A'), makeTask('B', 'completed')]
    addDependency(b, a)

    expect(server.update(b.id, { status: 'pending' }).status).toBe('blocked')
  })

  it('keeps a blocked status when only the title changes', () => {
    const [a, b] = [makeTask('A'), makeTask('B')]
    addDependency(b, a)
    expect(server.update(b.id, { title: 'B2', status: 'blocked' }).status).toBe('blocked')
  })

  it('unblocks dependents when a task is deleted', () => {
    const [a, b] = [makeTask('A'), makeTask('B')]
    addDependency(b, a)

    server.destroy(a.id)

    expect(server.list().map((t) => t.title)).toEqual(['B'])
    expect(fetchTask(b)).toMatchObject({ status: 'pending', dependencies: [] })
  })

  it('saves nothing from a rejected update', () => {
    const task = makeTask('A')
    httpError(() => server.update(task.id, { title: 'Renamed', status: 'blocked' }))
    expect(fetchTask(task).title).toBe('A')
  })
})

describe('adding dependencies', () => {
  let extract: Task, transform: Task, load: Task

  beforeEach(() => {
    extract = makeTask('Extract')
    transform = makeTask('Transform')
    load = makeTask('Load')
  })

  it('adds a dependency and blocks the task', () => {
    const task = addDependency(transform, extract)
    expect(task.dependencies).toEqual([extract.id])
    expect(task.status).toBe('blocked')
  })

  it.each([{}, { depends_on_id: 'abc' }, { depends_on_id: 999 }, { depends_on_id: null }])(
    'validates the payload %j',
    (payload) => {
      const error = httpError(() => server.addDependency(transform.id, payload))
      expect(error.status).toBe(400)
      expect(error.body).toHaveProperty('depends_on_id')
    },
  )

  it.each([999, 'abc'])('returns 404 for task id %s', (id) => {
    const error = httpError(() => server.addDependency(id, { depends_on_id: extract.id }))
    expect(error.status).toBe(404)
  })

  it('returns 409 for a duplicate', () => {
    addDependency(transform, extract)
    const error = httpError(() => addDependency(transform, extract))
    expect(error.status).toBe(409)
    expect(fetchTask(transform).dependencies).toEqual([extract.id])
  })

  it('rejects a self dependency', () => {
    const error = httpError(() => addDependency(extract, extract))
    expect(error.status).toBe(400)
    expect(error.body.cycle).toEqual([
      { id: extract.id, title: 'Extract' },
      { id: extract.id, title: 'Extract' },
    ])
  })

  it('returns the closed cycle path with titles', () => {
    addDependency(transform, extract)
    addDependency(load, transform)

    const error = httpError(() => addDependency(extract, load))

    expect(error.status).toBe(400)
    const cycle = error.body.cycle as { title: string }[]
    expect(cycle.map((step) => step.title)).toEqual(['Extract', 'Load', 'Transform', 'Extract'])
    expect(error.body.detail).toContain('Extract → Load → Transform → Extract')
    expect(fetchTask(extract).dependencies).toEqual([])
  })
})

describe('removing dependencies', () => {
  let a: Task, b: Task

  beforeEach(() => {
    a = makeTask('A')
    b = makeTask('B')
    addDependency(b, a)
  })

  it('removes a dependency and unblocks the task', () => {
    server.removeDependency(b.id, a.id)
    expect(fetchTask(b)).toMatchObject({ status: 'pending', dependencies: [] })
  })

  it('returns 404 for a dependency that does not exist', () => {
    expect(httpError(() => server.removeDependency(a.id, b.id)).status).toBe(404)
  })

  it('returns 404 for malformed ids', () => {
    expect(httpError(() => server.removeDependency(b.id, 'abc')).status).toBe(404)
    expect(httpError(() => server.removeDependency(999, a.id)).status).toBe(404)
    expect(httpError(() => server.removeDependency('abc', a.id)).status).toBe(404)
  })
})

describe('demo data', () => {
  beforeEach(() => {
    storage = memoryStorage()
    server = new DemoServer(storage)
  })

  it('seeds a consistent graph', () => {
    const tasks = server.list()
    const byId = new Map(tasks.map((t) => [t.id, t]))

    expect(tasks).toHaveLength(12)
    for (const task of tasks.filter((t) => t.status !== 'completed')) {
      const blocked = task.dependencies.some((id) => byId.get(id)!.status !== 'completed')
      expect(task.status === 'blocked', task.title).toBe(blocked)
    }
    expect(new Set(tasks.map((t) => t.status))).toEqual(
      new Set(['pending', 'in_progress', 'completed', 'blocked']),
    )
  })

  it('matches the project that seed_demo creates', () => {
    const rows = server.list().map((t) => [t.id, t.status, t.dependencies, t.dependents])
    expect(rows).toEqual([
      [1, 'completed', [], [3, 4, 6]],
      [2, 'completed', [], [3, 4, 7]],
      [3, 'completed', [1, 2], [5, 9]],
      [4, 'in_progress', [1, 2], [9]],
      [5, 'in_progress', [3], [8, 10]],
      [6, 'pending', [1], [12]],
      [7, 'pending', [2], []],
      [8, 'blocked', [5], [11]],
      [9, 'blocked', [3, 4], [10]],
      [10, 'blocked', [5, 9], [11]],
      [11, 'blocked', [8, 10], [12]],
      [12, 'blocked', [11, 6], []],
    ])
  })

  it('rejects the cycle shown in the README', () => {
    const error = httpError(() => server.addDependency(5, { depends_on_id: 11 }))
    expect(error.body.detail).toBe(
      'Adding this dependency would create a cycle: Model staging layer in dbt → ' +
        'Build customer 360 dashboard → Add data quality checks → Model staging layer in dbt',
    )
  })

  it('keeps changes across page loads', () => {
    server.create({ title: 'Document lineage' })
    server.destroy(7)

    const titles = new DemoServer(storage).list().map((t) => t.title)

    expect(titles).toHaveLength(12)
    expect(titles).toContain('Document lineage')
    expect(titles).not.toContain('Publish data catalog entries')
  })

  it('does not reuse ids of deleted tasks', () => {
    server.destroy(12)
    expect(server.create({ title: 'New' }).id).toBe(13)
  })

  it('resets to the sample project', () => {
    server.update(5, { status: 'completed' })
    server.create({ title: 'Extra' })

    server.reset()

    const tasks = server.list()
    expect(tasks).toHaveLength(12)
    expect(tasks[4].status).toBe('in_progress')
  })

  it('reseeds when the saved data is unreadable', () => {
    storage.setItem('taskweave-demo', '{not json')
    expect(new DemoServer(storage).list()).toHaveLength(12)
  })
})
