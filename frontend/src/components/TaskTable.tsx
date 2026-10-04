import clsx from 'clsx'
import type { Task } from '../types'
import { StatusBadge } from './StatusBadge'

interface Props {
  tasks: Task[]
  selectedId: number | null
  onSelect: (id: number) => void
}

export function TaskTable({ tasks, selectedId, onSelect }: Props) {
  const titles = new Map(tasks.map((t) => [t.id, t.title]))

  return (
    <div className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
      <table className="w-full table-fixed text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold tracking-wide text-slate-500 uppercase">
          <tr>
            <th className="px-4 py-3">Task</th>
            <th className="hidden w-36 px-4 py-3 sm:table-cell">Status</th>
            <th className="hidden w-[34%] px-4 py-3 md:table-cell">Depends on</th>
            <th className="hidden w-32 px-4 py-3 text-right lg:table-cell">Required by</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {tasks.map((task) => (
            <tr
              key={task.id}
              onClick={() => onSelect(task.id)}
              className={clsx(
                'cursor-pointer transition hover:bg-slate-50',
                selectedId === task.id && 'bg-indigo-50/60 hover:bg-indigo-50/60',
              )}
            >
              <td className="px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-medium text-slate-900">{task.title}</p>
                  <StatusBadge status={task.status} className="shrink-0 sm:hidden" />
                </div>
                {task.description && (
                  <p className="mt-0.5 truncate text-slate-500">{task.description}</p>
                )}
              </td>
              <td className="hidden px-4 py-3 sm:table-cell">
                <StatusBadge status={task.status} />
              </td>
              <td className="hidden px-4 py-3 md:table-cell">
                <div className="flex flex-wrap gap-1">
                  {task.dependencies.length === 0 && <span className="text-slate-400">None</span>}
                  {task.dependencies.slice(0, 2).map((id) => (
                    <span
                      key={id}
                      className="max-w-44 truncate rounded-md bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600"
                    >
                      {titles.get(id)}
                    </span>
                  ))}
                  {task.dependencies.length > 2 && (
                    <span className="rounded-md px-1.5 py-0.5 text-xs text-slate-500">
                      +{task.dependencies.length - 2} more
                    </span>
                  )}
                </div>
              </td>
              <td className="hidden px-4 py-3 text-right text-slate-600 tabular-nums lg:table-cell">
                {task.dependents.length || '-'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
