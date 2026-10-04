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
