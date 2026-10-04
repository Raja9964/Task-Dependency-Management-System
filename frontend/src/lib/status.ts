import type { TaskStatus } from '../types'

export const STATUS_ORDER: TaskStatus[] = ['blocked', 'pending', 'in_progress', 'completed']

export const STATUS_META: Record<
  TaskStatus,
  { label: string; badge: string; dot: string; color: string }
> = {
  pending: {
    label: 'Pending',
    badge: 'bg-slate-100 text-slate-700 ring-slate-300',
    dot: 'bg-slate-400',
    color: '#94a3b8',
  },
  in_progress: {
    label: 'In progress',
    badge: 'bg-blue-50 text-blue-700 ring-blue-200',
    dot: 'bg-blue-500',
    color: '#3b82f6',
  },
  completed: {
    label: 'Completed',
    badge: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    dot: 'bg-emerald-500',
    color: '#10b981',
  },
  blocked: {
    label: 'Blocked',
    badge: 'bg-amber-50 text-amber-800 ring-amber-200',
    dot: 'bg-amber-500',
    color: '#f59e0b',
  },
}

// Statuses a person can pick; "blocked" is derived by the API.
export const SETTABLE_STATUSES: TaskStatus[] = ['pending', 'in_progress', 'completed']
