import clsx from 'clsx'
import { GitBranch, Link2 } from 'lucide-react'
import { STATUS_META, STATUS_ORDER } from '../lib/status'
import type { Task } from '../types'

interface Props {
  tasks: Task[]
  selectedId: number | null
  onSelect: (id: number) => void
}

export function BoardView({ tasks, selectedId, onSelect }: Props) {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {STATUS_ORDER.map((status) => {
        const column = tasks.filter((t) => t.status === status)
        return (
          <section key={status} className="rounded-xl bg-slate-100/70 p-3 ring-1 ring-slate-200">
            <h2 className="mb-3 flex items-center gap-2 px-1 text-sm font-semibold text-slate-700">
              <span className={clsx('size-2 rounded-full', STATUS_META[status].dot)} />
              {STATUS_META[status].label}
              <span className="ml-auto text-xs font-medium text-slate-500">{column.length}</span>
            </h2>
            <ul className="space-y-2">
              {column.map((task) => (
                <li key={task.id}>
                  <button
                    onClick={() => onSelect(task.id)}
                    className={clsx(
                      'w-full rounded-lg bg-white p-3 text-left shadow-sm ring-1 ring-slate-200 transition hover:ring-indigo-300',
                      selectedId === task.id && 'ring-2 ring-indigo-500',
                    )}
                  >
                    <p className="text-sm font-medium text-slate-900">{task.title}</p>
                    {task.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-slate-500">{task.description}</p>
                    )}
                    <div className="mt-2 flex gap-3 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1" title="Depends on">
                        <Link2 className="size-3.5" />
                        {task.dependencies.length}
                      </span>
                      <span className="inline-flex items-center gap-1" title="Required by">
                        <GitBranch className="size-3.5" />
                        {task.dependents.length}
                      </span>
                    </div>
                  </button>
                </li>
              ))}
              {column.length === 0 && (
                <li className="rounded-lg border border-dashed border-slate-300 px-3 py-6 text-center text-xs text-slate-400">
                  No tasks
                </li>
              )}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
