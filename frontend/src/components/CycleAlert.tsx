import { ArrowRight, TriangleAlert } from 'lucide-react'
import { Fragment } from 'react'
import type { CycleStep } from '../types'

export function CycleAlert({ cycle }: { cycle: CycleStep[] }) {
  return (
    <div role="alert" className="rounded-lg bg-rose-50 p-3 text-sm ring-1 ring-rose-200">
      <p className="flex items-center gap-1.5 font-medium text-rose-800">
        <TriangleAlert className="size-4" />
        That dependency would create a cycle
      </p>
      <p className="mt-1 text-rose-700">Each task below would end up waiting on the next:</p>
      <ol className="mt-2 flex flex-wrap items-center gap-1.5" aria-label="Cycle path">
        {cycle.map((step, i) => (
          <Fragment key={`${step.id}-${i}`}>
            {i > 0 && <ArrowRight className="size-3.5 text-rose-400" aria-hidden />}
            <li className="rounded-md bg-white px-2 py-0.5 font-medium text-rose-900 ring-1 ring-rose-200">
              {step.title}
            </li>
          </Fragment>
        ))}
      </ol>
    </div>
  )
}
