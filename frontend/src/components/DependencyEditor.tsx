import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { ApiError } from '../api/client'
import { useAddDependency, useRemoveDependency } from '../api/tasks'
import type { CycleStep, Task } from '../types'
import { CycleAlert } from './CycleAlert'
import { StatusBadge } from './StatusBadge'

interface Props {
  task: Task
  tasks: Task[]
  onSelect: (id: number) => void
}

export function DependencyEditor({ task, tasks, onSelect }: Props) {
  const [candidate, setCandidate] = useState('')
  const [cycle, setCycle] = useState<CycleStep[] | null>(null)
  const addDependency = useAddDependency()
  const removeDependency = useRemoveDependency()

  const byId = new Map(tasks.map((t) => [t.id, t]))
  const dependencies = task.dependencies.flatMap((id) => byId.get(id) ?? [])
  const options = tasks.filter((t) => t.id !== task.id && !task.dependencies.includes(t.id))

  const add = () => {
    if (!candidate) return
    setCycle(null)
    addDependency.mutate(
      { id: task.id, dependsOnId: Number(candidate) },
      {
        onSuccess: () => setCandidate(''),
        onError: (error) => {
          if (error instanceof ApiError && error.cycle) setCycle(error.cycle)
          else toast.error(error.message)
        },
      },
    )
  }

  const remove = (dependsOnId: number) => {
    setCycle(null)
    removeDependency.mutate(
      { id: task.id, dependsOnId },
      { onError: (error) => toast.error(error.message) },
    )
  }

  return (
    <section className="space-y-3">
      <h3 className="section-title">Depends on</h3>
      {dependencies.length === 0 ? (
        <p className="text-sm text-slate-500">No dependencies. This task can start any time.</p>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-lg ring-1 ring-slate-200">
          {dependencies.map((dep) => (
            <li key={dep.id} className="flex items-center gap-2 px-3 py-2">
              <button
                onClick={() => onSelect(dep.id)}
                className="min-w-0 flex-1 truncate text-left text-sm font-medium hover:text-indigo-600"
              >
                {dep.title}
              </button>
              <StatusBadge status={dep.status} />
              <button
                onClick={() => remove(dep.id)}
                className="icon-btn size-7"
                aria-label={`Remove dependency on ${dep.title}`}
                disabled={removeDependency.isPending}
              >
                <X className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex gap-2">
        <select
          aria-label="Add a dependency"
          value={candidate}
          onChange={(e) => {
            setCandidate(e.target.value)
            setCycle(null)
          }}
          className="input mt-0 flex-1"
        >
          <option value="">Add a dependency...</option>
          {options.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </select>
        <button
          onClick={add}
          disabled={!candidate || addDependency.isPending}
          className="btn-secondary"
        >
          <Plus className="size-4" />
          Add
        </button>
      </div>

      {cycle && <CycleAlert cycle={cycle} />}
    </section>
  )
}
