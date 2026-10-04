import { RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { useResetDemo } from '../api/tasks'

const REPO_URL = 'https://github.com/Raja9964/TaskWeave'

function GitHubMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden className={className}>
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  )
}

const linkClass =
  'inline-flex items-center gap-1.5 rounded-sm font-medium text-slate-200 transition hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-60'

export function DemoBanner({ onReset }: { onReset: () => void }) {
  const reset = useResetDemo()

  const confirmReset = () => {
    if (!window.confirm('Reset the demo? Your changes will be replaced by the sample project.'))
      return
    reset.mutate(undefined, {
      onSuccess: () => {
        onReset()
        toast.success('Demo data reset')
      },
      onError: (error) => toast.error(error.message),
    })
  }

  return (
    <aside aria-label="About this demo" className="bg-slate-900 text-xs text-slate-300">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-5 gap-y-1.5 px-4 py-2 sm:px-6">
        <p className="flex items-center gap-2">
          <span className="size-1.5 shrink-0 rounded-full bg-emerald-400" aria-hidden />
          <span>
            <strong className="font-semibold text-white">Live demo</strong> · data stays in your
            browser
          </span>
        </p>
        <div className="flex items-center gap-4 sm:ml-auto">
          <button
            type="button"
            onClick={confirmReset}
            disabled={reset.isPending}
            className={linkClass}
          >
            <RotateCcw className="size-3.5" />
            Reset demo data
          </button>
          <a href={REPO_URL} target="_blank" rel="noreferrer" className={linkClass}>
            <GitHubMark className="size-3.5" />
            View source
          </a>
        </div>
      </div>
    </aside>
  )
}
