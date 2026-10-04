import clsx from 'clsx'
import { KanbanSquare, List, Network, Plus } from 'lucide-react'
import { lazy, Suspense, useState, useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { DEMO_MODE } from './api/client'
import { useCreateTask, useTasks } from './api/tasks'
import { BoardView } from './components/BoardView'
import { DemoBanner } from './components/DemoBanner'
import { Modal } from './components/Modal'
import { TaskForm } from './components/TaskForm'
import { TaskPanel } from './components/TaskPanel'
import { TaskTable } from './components/TaskTable'
import type { Task } from './types'

// React Flow and dagre are the heaviest dependencies, so the graph loads on demand.
const GraphView = lazy(() =>
  import('./components/GraphView').then((m) => ({ default: m.GraphView })),
)

const VIEWS = [
  { id: 'list', label: 'List', icon: List },
  { id: 'board', label: 'Board', icon: KanbanSquare },
  { id: 'graph', label: 'Graph', icon: Network },
] as const

type View = (typeof VIEWS)[number]['id']

function readView(): View {
  const hash = window.location.hash.slice(1)
  return VIEWS.some((v) => v.id === hash) ? (hash as View) : 'list'
}

function useHashView(): View {
  return useSyncExternalStore((notify) => {
    window.addEventListener('hashchange', notify)
    return () => window.removeEventListener('hashchange', notify)
  }, readView)
}

function Stats({ tasks }: { tasks: Task[] }) {
  const count = (status: Task['status']) => tasks.filter((t) => t.status === status).length
  const done = count('completed')
  const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0
  const stats = [
    { label: 'Completed', value: `${done}/${tasks.length}`, extra: `${pct}%` },
    { label: 'In progress', value: count('in_progress') },
    { label: 'Ready to start', value: count('pending') },
    { label: 'Blocked', value: count('blocked') },
  ]
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {stats.map((s, i) => (
        <div key={s.label} className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
          <dt className="text-xs font-medium text-slate-500">{s.label}</dt>
          <dd className="mt-1 flex items-baseline gap-2 text-2xl font-semibold tabular-nums">
            {s.value}
            {s.extra && <span className="text-sm font-medium text-emerald-600">{s.extra}</span>}
          </dd>
          {i === 0 && (
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
            </div>
          )}
        </div>
      ))}
    </dl>
  )
}

export default function App() {
  const view = useHashView()
  const { data: tasks = [], isPending, error } = useTasks()
  const createTask = useCreateTask()
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [creating, setCreating] = useState(false)

  const selected = tasks.find((t) => t.id === selectedId) ?? null

  const viewProps = { tasks, selectedId, onSelect: setSelectedId }

  return (
    <div className="min-h-screen">
      {DEMO_MODE && <DemoBanner onReset={() => setSelectedId(null)} />}

      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-4 sm:px-6">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="size-8" />
          <div>
            <h1 className="text-lg leading-tight font-semibold">TaskWeave</h1>
            <p className="text-xs text-slate-500">Plan work as a dependency graph</p>
          </div>
          <button onClick={() => setCreating(true)} className="btn-primary ml-auto shrink-0">
            <Plus className="size-4" />
            New task
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6">
        <Stats tasks={tasks} />

        <nav className="inline-flex rounded-lg bg-white p-1 shadow-sm ring-1 ring-slate-200">
          {VIEWS.map(({ id, label, icon: Icon }) => (
            <a
              key={id}
              href={`#${id}`}
              aria-current={view === id ? 'page' : undefined}
              className={clsx(
                'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition',
                view === id ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100',
              )}
            >
              <Icon className="size-4" />
              {label}
            </a>
          ))}
        </nav>

        {error ? (
          <div className="rounded-xl bg-rose-50 p-6 text-sm text-rose-800 ring-1 ring-rose-200">
            {error.message}
          </div>
        ) : isPending ? (
          <div className="rounded-xl bg-white p-10 text-center text-sm text-slate-500 ring-1 ring-slate-200">
            Loading tasks...
          </div>
        ) : tasks.length === 0 ? (
          <div className="rounded-xl bg-white p-12 text-center ring-1 ring-slate-200">
            <p className="font-medium">No tasks yet</p>
            <p className="mt-1 text-sm text-slate-500">
              {DEMO_MODE ? (
                'Create one, or reset the demo data to bring back the sample project.'
              ) : (
                <>
                  Create one, or run <code>python manage.py seed_demo</code> to load sample data.
                </>
              )}
            </p>
          </div>
        ) : view === 'graph' ? (
          <Suspense fallback={<div className="h-[480px] rounded-xl bg-white ring-1 ring-slate-200" />}>
            <GraphView {...viewProps} />
          </Suspense>
        ) : view === 'board' ? (
          <BoardView {...viewProps} />
        ) : (
          <TaskTable {...viewProps} />
        )}
      </main>

      {selected && (
        <TaskPanel
          task={selected}
          tasks={tasks}
          onSelect={setSelectedId}
          onClose={() => setSelectedId(null)}
        />
      )}

      {creating && (
        <Modal title="New task" onClose={() => setCreating(false)}>
          <TaskForm
            submitLabel="Create task"
            pending={createTask.isPending}
            onCancel={() => setCreating(false)}
            onSubmit={(input) =>
              createTask.mutate(input, {
                onSuccess: (task) => {
                  toast.success(`Created "${task.title}"`)
                  setCreating(false)
                  setSelectedId(task.id)
                },
                onError: (err) => toast.error(err.message),
              })
            }
          />
        </Modal>
      )}
    </div>
  )
}
