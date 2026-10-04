// The REST endpoints from backend/tasks/views.py and serializers.py, answered in the browser.
import type { Task, TaskStatus } from '../types'
import {
  type Db,
  type KeyValueStorage,
  type TaskRow,
  dependencyIds,
  dependentIds,
  getTask,
  insertTask,
  readDb,
  timestamp,
  writeDb,
} from './db'
import { seedDemo } from './seed'
import * as services from './services'

export class HttpError extends Error {
  readonly status: number
  readonly body: Record<string, unknown>

  constructor(status: number, body: Record<string, unknown>) {
    super(typeof body.detail === 'string' ? body.detail : JSON.stringify(body))
    this.status = status
    this.body = body
  }
}

class FieldError extends Error {}

type TaskFields = Partial<Pick<TaskRow, 'title' | 'description' | 'status'>>

const STATUSES: TaskStatus[] = ['pending', 'in_progress', 'completed', 'blocked']

// Python type names, so messages match the ones Django REST Framework returns.
function pythonType(value: unknown) {
  if (value === null) return 'NoneType'
  if (Array.isArray(value)) return 'list'
  switch (typeof value) {
    case 'string':
      return 'str'
    case 'boolean':
      return 'bool'
    case 'number':
      return Number.isInteger(value) ? 'int' : 'float'
    default:
      return 'dict'
  }
}

function parsePk(value: unknown): number | null {
  if (typeof value === 'number') return Number.isInteger(value) ? value : null
  if (typeof value === 'string' && /^\s*-?\d+\s*$/.test(value)) return Number(value)
  return null
}

function asObject(data: unknown): Record<string, unknown> {
  if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
    return data as Record<string, unknown>
  }
  throw new HttpError(400, {
    non_field_errors: [`Invalid data. Expected a dictionary, but got ${pythonType(data)}.`],
  })
}

function getObject(db: Db, id: unknown): TaskRow {
  const pk = parsePk(id)
  const task = pk === null ? undefined : getTask(db, pk)
  if (task) return task
  throw new HttpError(404, {
    detail: pk === null ? 'Not found.' : 'No Task matches the given query.',
  })
}

function text(value: unknown, allowBlank: boolean) {
  if (value === null) throw new FieldError('This field may not be null.')
  if (typeof value !== 'string' && typeof value !== 'number') {
    throw new FieldError('Not a valid string.')
  }
  const result = String(value).trim()
  if (!result && !allowBlank) throw new FieldError('This field may not be blank.')
  if (result.includes('\0')) throw new FieldError('Null characters are not allowed.')
  return result
}

function validateTask(db: Db, instance: TaskRow | null, data: unknown, partial: boolean) {
  const input = asObject(data)
  const values: TaskFields = {}
  const errors: Record<string, string[]> = {}

  const field = <K extends keyof TaskFields>(
    name: K,
    required: boolean,
    parse: (value: unknown) => TaskFields[K],
  ) => {
    if (input[name] === undefined) {
      if (required && !partial) errors[name] = ['This field is required.']
      return
    }
    try {
      values[name] = parse(input[name])
    } catch (error) {
      if (!(error instanceof FieldError || error instanceof services.InvalidStatusChange)) {
        throw error
      }
      errors[name] = [error.message]
    }
  }

  field('title', true, (value) => {
    const title = text(value, false)
    if ([...title].length > 255) {
      throw new FieldError('Ensure this field has no more than 255 characters.')
    }
    return title
  })
  field('description', false, (value) => text(value, true))
  field('status', false, (value) => {
    if (value === null) throw new FieldError('This field may not be null.')
    const status = STATUSES.find((choice) => choice === value)
    if (!status) throw new FieldError(`"${String(value)}" is not a valid choice.`)
    services.checkStatusChange(db, instance, status)
    return status
  })

  if (Object.keys(errors).length) throw new HttpError(400, errors)
  return values
}

function validateDependsOn(db: Db, data: unknown): TaskRow {
  const value = asObject(data).depends_on_id
  let message: string
  if (value === undefined) {
    message = 'This field is required.'
  } else if (value === null) {
    message = 'This field may not be null.'
  } else {
    const pk = parsePk(value)
    const task = pk === null ? undefined : getTask(db, pk)
    if (task) return task
    message =
      pk === null
        ? `Incorrect type. Expected pk value, received ${pythonType(value)}.`
        : `Invalid pk "${String(value)}" - object does not exist.`
  }
  throw new HttpError(400, { depends_on_id: [message] })
}

function serialize(db: Db, task: TaskRow): Task {
  return {
    id: task.id,
    title: task.title,
    description: task.description,
    status: task.status,
    dependencies: dependencyIds(db, task.id),
    dependents: dependentIds(db, task.id),
    created_at: task.created_at,
    updated_at: task.updated_at,
  }
}

export class DemoServer {
  private readonly storage: KeyValueStorage

  constructor(storage: KeyValueStorage) {
    this.storage = storage
  }

  private load(): Db {
    const db = readDb(this.storage)
    if (db) return db
    const seeded = seedDemo()
    writeDb(this.storage, seeded)
    return seeded
  }

  // Each write runs on a fresh copy that is only saved if nothing throws, like a transaction.
  private atomic<T>(write: (db: Db) => T): T {
    const db = this.load()
    const result = write(db)
    writeDb(this.storage, db)
    return result
  }

  list(): Task[] {
    const db = this.load()
    return db.tasks.map((task) => serialize(db, task))
  }

  retrieve(id: unknown): Task {
    const db = this.load()
    return serialize(db, getObject(db, id))
  }

  create(data: unknown): Task {
    return this.atomic((db) => {
      const values = validateTask(db, null, data, false)
      const task = insertTask(db, {
        title: values.title!,
        description: values.description ?? '',
        status: values.status ?? 'pending',
      })
      return serialize(db, task)
    })
  }

  update(id: unknown, data: unknown, partial = true): Task {
    return this.atomic((db) => {
      const task = getObject(db, id)
      const previousStatus = task.status
      Object.assign(task, validateTask(db, task, data, partial), { updated_at: timestamp() })
      if (task.status !== previousStatus) services.propagateStatus(db, task)
      return serialize(db, task)
    })
  }

  destroy(id: unknown): void {
    this.atomic((db) => services.deleteTask(db, getObject(db, id)))
  }

  addDependency(id: unknown, data: unknown): Task {
    return this.atomic((db) => {
      const task = getObject(db, id)
      const dependsOn = validateDependsOn(db, data)
      try {
        services.addDependency(db, task, dependsOn)
      } catch (error) {
        if (error instanceof services.CycleError) {
          throw new HttpError(400, {
            detail: error.message,
            cycle: error.path.map(({ id, title }) => ({ id, title })),
          })
        }
        if (error instanceof services.DuplicateDependency) {
          throw new HttpError(409, { detail: error.message })
        }
        throw error
      }
      return serialize(db, task)
    })
  }

  removeDependency(id: unknown, dependsOnId: unknown): void {
    this.atomic((db) => {
      const task = getObject(db, id)
      const pk = parsePk(dependsOnId)
      if (pk === null) throw new HttpError(404, { detail: 'Not found.' })
      if (!services.removeDependency(db, task, pk)) {
        throw new HttpError(404, { detail: `"${task.title}" does not depend on task ${pk}.` })
      }
    })
  }

  reset(): void {
    writeDb(this.storage, seedDemo())
  }
}
