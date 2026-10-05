import clsx from 'clsx'
import { Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { useDeleteTask, useUpdateTask } from '../api/tasks'
import { SETTABLE_STATUSES, STATUS_META } from '../lib/status'
import type { Task, TaskStatus } from '../types'
import { DependencyEditor } from './DependencyEditor'
import { StatusBadge } from './StatusBadge'
import { TaskForm } from './TaskForm'

interface Props {
  task: Task
  tasks: Task[]
  onSelect: (id: number) => void
  onClose: () => void
}

export function TaskPanel({ task, tasks, onSelect, onClose }: Props) {
  const updateTask = useUpdateTask()
  const deleteTask = useDeleteTask()
  const byId = new Map(tasks.map((t) => [t.id, t]))
  const dependents = task.dependents.flatMap((id) => byId.get(id) ?? [])
  const waitingOn = task.dependencies
    .flatMap((id) => byId.get(id) ?? [])
    .filter((t) => t.status !== 'completed')

  const setStatus = (status: TaskStatus) =>
    updateTask.mutate(
      { id: task.id, patch: { status } },
      { onError: (error) => toast.error(error.message) },
    )

  const remove = () => {
    if (!window.confirm(`Delete "${task.title}"? Tasks that depend on it will be re-evaluated.`))
      return
    deleteTask.mutate(task.id, {
      onSuccess: () => {
        toast.success('Task deleted')
        onClose()
      },
      onError: (error) => toast.error(error.message),
    })
  }

  return (
    <aside
      aria-label="Task details"
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl"
    >
      <header className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500">Task #{task.id}</p>
          <h2 className="truncate text-lg font-semibold">{task.title}</h2>
        </div>
        <button onClick={onClose} className="icon-btn" aria-label="Close details">
          <X className="size-4" />
        </button>
      </header>

      <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="section-title">Status</h3>
            <StatusBadge status={task.status} />
          </div>
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
            {SETTABLE_STATUSES.map((status) => (
              <button
                key={status}
                onClick={() => setStatus(status)}
                disabled={updateTask.isPending || status === task.status}
                className={clsx(
                  'rounded-md px-2 py-1.5 text-sm font-medium transition',
                  status === task.status
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 disabled:opacity-60',
                )}
              >
                {STATUS_META[status].label}
              </button>
            ))}
          </div>
          {task.status === 'blocked' && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 ring-1 ring-amber-200">
              Waiting on {waitingOn.map((t) => t.title).join(', ')}. It unblocks automatically once
              they are completed.
            </p>
          )}
        </section>

        <DependencyEditor key={task.id} task={task} tasks={tasks} onSelect={onSelect} />

        <section className="space-y-2">
          <h3 className="section-title">Required by</h3>
          {dependents.length === 0 ? (
            <p className="text-sm text-slate-500">Nothing depends on this task yet.</p>
          ) : (
            <ul className="flex flex-wrap gap-1.5">
              {dependents.map((t) => (
                <li key={t.id}>
                  <button
                    onClick={() => onSelect(t.id)}
                    className="rounded-md bg-slate-100 px-2 py-1 text-sm text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
                  >
                    {t.title}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h3 className="section-title">Details</h3>
          <div className="-mx-5">
            <TaskForm
              key={`${task.id}-${task.updated_at}`}
              initial={{ title: task.title, description: task.description, status: task.status }}
              submitLabel="Save changes"
              pending={updateTask.isPending}
              showStatus={false}
              onSubmit={({ title, description }) =>
                updateTask.mutate(
                  { id: task.id, patch: { title, description } },
                  {
                    onSuccess: () => toast.success('Task updated'),
                    onError: (error) => toast.error(error.message),
                  },
                )
              }
            />
          </div>
        </section>
      </div>

      <footer className="border-t border-slate-100 px-5 py-3">
        <button onClick={remove} disabled={deleteTask.isPending} className="btn-danger">
          <Trash2 className="size-4" />
          Delete task
        </button>
      </footer>
    </aside>
  )
}
