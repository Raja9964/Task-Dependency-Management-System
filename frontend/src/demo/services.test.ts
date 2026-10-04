// Mirrors backend/tasks/tests/test_cycles.py and test_status.py.
import { beforeEach, describe, expect, it } from 'vitest'
import type { TaskStatus } from '../types'
import { type Db, type TaskRow, dependencyIds, emptyDb, getTask, insertTask } from './db'
import {
  CycleError,
  InvalidStatusChange,
  addDependency,
  checkStatusChange,
  deleteTask,
  deriveStatus,
  findCycle,
  propagateStatus,
  refreshStatuses,
  removeDependency,
} from './services'

let db: Db

beforeEach(() => {
  db = emptyDb()
})

const makeTask = (title: string, status: TaskStatus = 'pending') =>
  insertTask(db, { title, description: '', status })

// Inserts the edge directly, skipping cycle checks and status updates.
const link = (task: TaskRow, dependsOn: TaskRow) => {
  db.dependencies.push({ task: task.id, depends_on: dependsOn.id })
}

const statusOf = (task: TaskRow) => getTask(db, task.id)!.status

function catchError(fn: () => unknown) {
  try {
    fn()
  } catch (error) {
    return error
  }
  throw new Error('Expected an error')
}

describe('findCycle', () => {
  let a: TaskRow, b: TaskRow, c: TaskRow

  beforeEach(() => {
    a = makeTask('A')
    b = makeTask('B')
    c = makeTask('C')
  })

  it('treats a self dependency as a cycle', () => {
    expect(findCycle(db, a.id, a.id)).toEqual([a.id, a.id])
  })

  it('finds a direct cycle', () => {
    link(b, a)
    expect(findCycle(db, a.id, b.id)).toEqual([a.id, b.id, a.id])
  })

  it('returns the closed path of an indirect cycle', () => {
    link(c, b)
    link(b, a)
    expect(findCycle(db, a.id, c.id)).toEqual([a.id, c.id, b.id, a.id])
  })

  it('finds no cycle between independent tasks', () => {
    expect(findCycle(db, a.id, b.id)).toBeNull()
  })

  it('allows a redundant edge along an existing chain', () => {
    link(c, b)
    link(b, a)
    expect(findCycle(db, c.id, a.id)).toBeNull()
  })

  it('does not treat a diamond as a cycle', () => {
    const d = makeTask('D')
    link(b, a)
    link(c, a)
    link(d, b)
    expect(findCycle(db, d.id, c.id)).toBeNull()
  })

  it('reports the shortest cycle', () => {
    const d = makeTask('D')
    link(b, a)
    link(c, b)
    link(d, c)
    link(d, a)
    expect(findCycle(db, a.id, d.id)).toEqual([a.id, d.id, a.id])
  })
})

describe('addDependency cycles', () => {
  it('rejects the dependency with the task path', () => {
    const [design, build, ship] = [makeTask('Design'), makeTask('Build'), makeTask('Ship')]
    addDependency(db, build, design)
    addDependency(db, ship, build)

    const error = catchError(() => addDependency(db, design, ship))

    expect(error).toBeInstanceOf(CycleError)
    expect((error as CycleError).path.map((t) => t.title)).toEqual([
      'Design',
      'Ship',
      'Build',
      'Design',
    ])
    expect((error as CycleError).message).toContain('Design → Ship → Build → Design')
    expect(dependencyIds(db, design.id)).toEqual([])
  })
})

describe('deriveStatus', () => {
  it('never downgrades a completed task', () => {
    expect(deriveStatus('completed', ['pending', 'blocked'])).toBe('completed')
  })

  it.each<TaskStatus>(['pending', 'in_progress', 'blocked'])(
    'blocks a %s task while any dependency is unfinished',
    (current) => {
      expect(deriveStatus(current, ['completed', 'in_progress'])).toBe('blocked')
    },
  )

  it('turns a blocked task pending once its dependencies finish', () => {
    expect(deriveStatus('blocked', ['completed', 'completed'])).toBe('pending')
    expect(deriveStatus('blocked', [])).toBe('pending')
  })

  it('keeps the status of unblocked tasks', () => {
    expect(deriveStatus('in_progress', ['completed'])).toBe('in_progress')
    expect(deriveStatus('pending', [])).toBe('pending')
  })
})

describe('checkStatusChange', () => {
  let prereq: TaskRow, task: TaskRow

  beforeEach(() => {
    prereq = makeTask('Prereq')
    task = makeTask('Task')
    addDependency(db, task, prereq)
  })

  it('refuses blocked as a manual status', () => {
    expect(() => checkStatusChange(db, prereq, 'blocked')).toThrow(InvalidStatusChange)
    expect(() => checkStatusChange(db, null, 'blocked')).toThrow(InvalidStatusChange)
  })

  it.each<TaskStatus>(['in_progress', 'completed'])(
    'refuses %s while dependencies are unfinished',
    (status) => {
      expect(() => checkStatusChange(db, task, status)).toThrow(/Prereq/)
    },
  )

  it('always allows an unchanged status', () => {
    expect(task.status).toBe('blocked')
    expect(() => checkStatusChange(db, task, 'blocked')).not.toThrow()
  })

  it('allows finishing once dependencies are completed', () => {
    prereq.status = 'completed'
    expect(() => checkStatusChange(db, task, 'completed')).not.toThrow()
  })
})

describe('status cascade', () => {
  const setStatus = (task: TaskRow, status: TaskStatus) => {
    task.status = status
    propagateStatus(db, task)
  }

  it('blocks a task that gains an unfinished dependency', () => {
    const [a, b] = [makeTask('A'), makeTask('B', 'in_progress')]
    addDependency(db, b, a)
    expect(statusOf(b)).toBe('blocked')
  })

  it('does not downgrade a completed task that gains a dependency', () => {
    const [a, b] = [makeTask('A'), makeTask('B', 'completed')]
    addDependency(db, b, a)
    expect(statusOf(b)).toBe('completed')
  })

  it('unblocks a task only when every dependency is completed', () => {
    const [a, b, c] = [makeTask('A'), makeTask('B'), makeTask('C')]
    addDependency(db, c, a)
    addDependency(db, c, b)

    setStatus(a, 'completed')
    expect(statusOf(c)).toBe('blocked')

    setStatus(b, 'completed')
    expect(statusOf(c)).toBe('pending')
  })

  it('reopening a task blocks unfinished dependents only', () => {
    const a = makeTask('A', 'completed')
    const [working, done] = [makeTask('Working', 'in_progress'), makeTask('Done', 'completed')]
    addDependency(db, working, a)
    addDependency(db, done, a)

    setStatus(a, 'pending')

    expect(statusOf(working)).toBe('blocked')
    expect(statusOf(done)).toBe('completed')
  })

  it('follows a chain', () => {
    const [a, b, c] = [makeTask('A'), makeTask('B'), makeTask('C')]
    addDependency(db, b, a)
    addDependency(db, c, b)
    expect([statusOf(b), statusOf(c)]).toEqual(['blocked', 'blocked'])

    setStatus(a, 'completed')
    expect([statusOf(b), statusOf(c)]).toEqual(['pending', 'blocked'])

    setStatus(b, 'completed')
    expect(statusOf(c)).toBe('pending')
  })

  it('unblocks a task when its dependency is removed', () => {
    const [a, b] = [makeTask('A'), makeTask('B')]
    addDependency(db, b, a)
    expect(removeDependency(db, b, a.id)).toBe(true)
    expect(statusOf(b)).toBe('pending')
  })

  it('treats removing a missing dependency as a no-op', () => {
    const [a, b] = [makeTask('A'), makeTask('B')]
    expect(removeDependency(db, b, a.id)).toBe(false)
  })

  it('unblocks dependents when a prerequisite is deleted', () => {
    const [a, b] = [makeTask('A'), makeTask('B')]
    addDependency(db, b, a)
    deleteTask(db, a)
    expect(statusOf(b)).toBe('pending')
    expect(dependencyIds(db, b.id)).toEqual([])
  })

  it('repairs the whole downstream chain', () => {
    const root = makeTask('Root')
    const chain = [0, 1, 2, 3].map((i) => makeTask(`Step ${i}`, 'in_progress'))
    link(chain[0], root)
    for (let i = 1; i < chain.length; i++) link(chain[i], chain[i - 1])

    refreshStatuses(db, [chain[0].id])

    expect(chain.map(statusOf)).toEqual(['blocked', 'blocked', 'blocked', 'blocked'])
  })

  it('stops at completed tasks', () => {
    const root = makeTask('Root')
    const middle = makeTask('Middle', 'completed')
    const leaf = makeTask('Leaf', 'in_progress')
    link(middle, root)
    link(leaf, middle)

    refreshStatuses(db, [middle.id])

    expect(statusOf(middle)).toBe('completed')
    expect(statusOf(leaf)).toBe('in_progress')
  })
})
