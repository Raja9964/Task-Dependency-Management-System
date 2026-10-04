import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Task, TaskInput } from '../types'
import { request } from './client'

const TASKS_KEY = ['tasks'] as const

export const tasksApi = {
  list: () => request<Task[]>('/tasks/'),
  create: (input: TaskInput) =>
    request<Task>('/tasks/', { method: 'POST', body: JSON.stringify(input) }),
  update: (id: number, patch: Partial<TaskInput>) =>
    request<Task>(`/tasks/${id}/`, { method: 'PATCH', body: JSON.stringify(patch) }),
  remove: (id: number) => request<void>(`/tasks/${id}/`, { method: 'DELETE' }),
  addDependency: (id: number, dependsOnId: number) =>
    request<Task>(`/tasks/${id}/dependencies/`, {
      method: 'POST',
      body: JSON.stringify({ depends_on_id: dependsOnId }),
    }),
  removeDependency: (id: number, dependsOnId: number) =>
    request<void>(`/tasks/${id}/dependencies/${dependsOnId}/`, { method: 'DELETE' }),
}

export function useTasks() {
  return useQuery({ queryKey: TASKS_KEY, queryFn: tasksApi.list })
}

// Any write can ripple through dependent statuses, so every mutation refetches the list.
function useTaskMutation<TArgs, TResult>(fn: (args: TArgs) => Promise<TResult>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: TASKS_KEY }),
  })
}

export const useCreateTask = () => useTaskMutation(tasksApi.create)

export const useUpdateTask = () =>
  useTaskMutation(({ id, patch }: { id: number; patch: Partial<TaskInput> }) =>
    tasksApi.update(id, patch),
  )

export const useDeleteTask = () => useTaskMutation(tasksApi.remove)

export const useAddDependency = () =>
  useTaskMutation(({ id, dependsOnId }: { id: number; dependsOnId: number }) =>
    tasksApi.addDependency(id, dependsOnId),
  )

export const useRemoveDependency = () =>
  useTaskMutation(({ id, dependsOnId }: { id: number; dependsOnId: number }) =>
    tasksApi.removeDependency(id, dependsOnId),
  )
