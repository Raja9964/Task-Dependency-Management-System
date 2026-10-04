import type { TaskStatus } from '../types'

export interface TaskRow {
  id: number
  title: string
  description: string
  status: TaskStatus
  created_at: string
  updated_at: string
}

// `task` cannot start until `depends_on` is completed.
export interface DependencyRow {
  task: number
  depends_on: number
}

export interface Db {
  nextId: number
  tasks: TaskRow[]
  dependencies: DependencyRow[]
}

export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem'>

const STORAGE_KEY = 'taskweave-demo'
const VERSION = 1

export const emptyDb = (): Db => ({ nextId: 1, tasks: [], dependencies: [] })

export const timestamp = () => new Date().toISOString()

export const getTask = (db: Db, id: number) => db.tasks.find((task) => task.id === id)

export const dependencyIds = (db: Db, taskId: number) =>
  db.dependencies.filter((dep) => dep.task === taskId).map((dep) => dep.depends_on)

export const dependentIds = (db: Db, taskId: number) =>
  db.dependencies.filter((dep) => dep.depends_on === taskId).map((dep) => dep.task)

export function insertTask(db: Db, fields: Pick<TaskRow, 'title' | 'description' | 'status'>) {
  const now = timestamp()
  const task: TaskRow = { id: db.nextId++, ...fields, created_at: now, updated_at: now }
  db.tasks.push(task)
  return task
}

export function readDb(storage: KeyValueStorage): Db | null {
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? 'null')
    if (
      saved?.version === VERSION &&
      Number.isInteger(saved.nextId) &&
      Array.isArray(saved.tasks) &&
      Array.isArray(saved.dependencies)
    ) {
      return { nextId: saved.nextId, tasks: saved.tasks, dependencies: saved.dependencies }
    }
  } catch {
    // Unreadable data is treated like no data.
  }
  return null
}

export function writeDb(storage: KeyValueStorage, db: Db) {
  storage.setItem(STORAGE_KEY, JSON.stringify({ version: VERSION, ...db }))
}

export function memoryStorage(): KeyValueStorage {
  const items = new Map<string, string>()
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
  }
}

// localStorage can be blocked or full; the demo then keeps working until the page is closed.
export function browserStorage(): KeyValueStorage {
  let fallback: KeyValueStorage | null = null
  return {
    getItem(key) {
      if (fallback) return fallback.getItem(key)
      try {
        return window.localStorage.getItem(key)
      } catch {
        fallback = memoryStorage()
        return null
      }
    },
    setItem(key, value) {
      if (!fallback) {
        try {
          window.localStorage.setItem(key, value)
          return
        } catch {
          fallback = memoryStorage()
        }
      }
      fallback.setItem(key, value)
    },
  }
}
