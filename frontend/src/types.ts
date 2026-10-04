export type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'blocked'

export interface Task {
  id: number
  title: string
  description: string
  status: TaskStatus
  dependencies: number[]
  dependents: number[]
  created_at: string
  updated_at: string
}

export interface TaskInput {
  title: string
  description: string
  status: TaskStatus
}

export interface CycleStep {
  id: number
  title: string
}

// Implemented by the HTTP client and by the in-browser demo backend.
export interface TaskApi {
  list(): Promise<Task[]>
  create(input: TaskInput): Promise<Task>
  update(id: number, patch: Partial<TaskInput>): Promise<Task>
  remove(id: number): Promise<void>
  addDependency(id: number, dependsOnId: number): Promise<Task>
  removeDependency(id: number, dependsOnId: number): Promise<void>
}
