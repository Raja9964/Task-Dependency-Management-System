import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { demoApi, resetDemoData } from '../demo/api'
import type { Task, TaskApi, TaskInput } from '../types'
import { DEMO_MODE, request } from './client'

const TASKS_KEY = ['tasks'] as const

const httpApi: TaskApi = {
  list: () => request<Task[]>('/tasks/'),
  create: (input) => request<Task>('/tasks/', { method: 'POST', body: JSON.stringify(input) }),
  update: (id, patch) =>
    request<Task>(`/tasks/${id}/`, { method: 'PATCH', body: JSON.stringify(patch) }),
  remove: (id) => request<void>(`/tasks/${id}/`, { method: 'DELETE' }),
  addDependency: (id, dependsOnId) =>
    request<Task>(`/tasks/${id}/dependencies/`, {
      method: 'POST',
      body: JSON.stringify({ depends_on_id: dependsOnId }),
    }),
  removeDependency: (id, dependsOnId) =>
    request<void>(`/tasks/${id}/dependencies/${dependsOnId}/`, { method: 'DELETE' }),
}

// The static GitHub Pages build has no server, so it runs the API in the browser instead.
export const tasksApi: TaskApi = DEMO_MODE ? demoApi : httpApi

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

export const useResetDemo = () => useTaskMutation<void, void>(resetDemoData)
