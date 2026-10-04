// TypeScript port of backend/tasks/services.py for the in-browser demo.
import type { TaskStatus } from '../types'
import { type Db, type TaskRow, dependencyIds, dependentIds, getTask, timestamp } from './db'

export class DependencyError extends Error {}

export class DuplicateDependency extends DependencyError {}

export class CycleError extends DependencyError {
  readonly path: TaskRow[]

  constructor(path: TaskRow[]) {
    super(
      'Adding this dependency would create a cycle: ' + path.map((task) => task.title).join(' → '),
    )
    this.path = path
  }
}

export class InvalidStatusChange extends Error {}

// Returns the closed path of task ids that `taskId -> dependsOnId` would create, or null.
export function findCycle(db: Db, taskId: number, dependsOnId: number): number[] | null {
  if (taskId === dependsOnId) return [taskId, taskId]

  const graph = new Map<number, number[]>()
  for (const { task, depends_on } of db.dependencies) {
    graph.set(task, [...(graph.get(task) ?? []), depends_on])
  }

  // BFS from the prerequisite: if it can already reach the task, the new edge closes a loop.
  const parents = new Map<number, number | null>([[dependsOnId, null]])
  const queue = [dependsOnId]
  while (queue.length) {
    const node = queue.shift()!
    for (const next of graph.get(node) ?? []) {
      if (parents.has(next)) continue
      parents.set(next, node)
      if (next === taskId) {
        const path = [next]
        for (let step = parents.get(next); step != null; step = parents.get(step)) path.push(step)
        return [taskId, ...path.reverse()]
      }
      queue.push(next)
    }
  }
  return null
}

export function deriveStatus(current: TaskStatus, dependencyStatuses: TaskStatus[]): TaskStatus {
  if (current === 'completed') return current
  if (dependencyStatuses.some((status) => status !== 'completed')) return 'blocked'
  if (current === 'blocked') return 'pending'
  return current
}

export function unfinishedDependencies(db: Db, task: TaskRow) {
  const ids = new Set(dependencyIds(db, task.id))
  return db.tasks.filter((t) => ids.has(t.id) && t.status !== 'completed')
}

export function checkStatusChange(db: Db, task: TaskRow | null, newStatus: TaskStatus) {
  if (task && task.status === newStatus) return
  if (newStatus === 'blocked') {
    throw new InvalidStatusChange(
      'Blocked is set automatically while a task has unfinished dependencies.',
    )
  }
  if (task && (newStatus === 'in_progress' || newStatus === 'completed')) {
    const titles = unfinishedDependencies(db, task).map((t) => t.title)
    if (titles.length) {
      throw new InvalidStatusChange(`Finish these dependencies first: ${titles.join(', ')}.`)
    }
  }
}

// Re-derive the given tasks and keep walking downstream while anything changes.
export function refreshStatuses(db: Db, taskIds: number[]) {
  const queue = [...taskIds]
  while (queue.length) {
    const task = getTask(db, queue.shift()!)
    if (!task) continue
    const dependencyStatuses = dependencyIds(db, task.id).map((id) => getTask(db, id)!.status)
    const newStatus = deriveStatus(task.status, dependencyStatuses)
    if (newStatus === task.status) continue
    task.status = newStatus
    task.updated_at = timestamp()
    queue.push(...dependentIds(db, task.id))
  }
}

export function propagateStatus(db: Db, task: TaskRow) {
  refreshStatuses(db, [task.id, ...dependentIds(db, task.id)])
}

export function addDependency(db: Db, task: TaskRow, dependsOn: TaskRow) {
  if (db.dependencies.some((dep) => dep.task === task.id && dep.depends_on === dependsOn.id)) {
    throw new DuplicateDependency(`"${task.title}" already depends on "${dependsOn.title}".`)
  }

  const cycle = findCycle(db, task.id, dependsOn.id)
  if (cycle) throw new CycleError(cycle.map((id) => getTask(db, id)!))

  const dependency = { task: task.id, depends_on: dependsOn.id }
  db.dependencies.push(dependency)
  refreshStatuses(db, [task.id])
  return dependency
}

export function removeDependency(db: Db, task: TaskRow, dependsOnId: number) {
  const remaining = db.dependencies.filter(
    (dep) => !(dep.task === task.id && dep.depends_on === dependsOnId),
  )
  const deleted = remaining.length < db.dependencies.length
  db.dependencies = remaining
  if (deleted) refreshStatuses(db, [task.id])
  return deleted
}

export function deleteTask(db: Db, task: TaskRow) {
  const dependents = dependentIds(db, task.id)
  db.tasks = db.tasks.filter((t) => t.id !== task.id)
  db.dependencies = db.dependencies.filter(
    (dep) => dep.task !== task.id && dep.depends_on !== task.id,
  )
  refreshStatuses(db, dependents)
}
