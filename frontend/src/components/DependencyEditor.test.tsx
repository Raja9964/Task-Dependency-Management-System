import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Task } from '../types'
import { DependencyEditor } from './DependencyEditor'

const make = (id: number, title: string, dependencies: number[] = []): Task => ({
  id,
  title,
  description: '',
  status: 'pending',
  dependencies,
  dependents: [],
  created_at: '',
  updated_at: '',
})

function renderEditor(task: Task, tasks: Task[]) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <DependencyEditor task={task} tasks={tasks} onSelect={() => {}} />
    </QueryClientProvider>,
  )
}

afterEach(() => vi.unstubAllGlobals())

describe('DependencyEditor', () => {
  it('lists current dependencies', () => {
    const tasks = [make(1, 'Extract'), make(2, 'Load', [1])]
    renderEditor(tasks[1], tasks)
    expect(screen.getByRole('button', { name: 'Extract' })).toBeInTheDocument()
  })

  it('shows the cycle path when the API rejects a dependency', async () => {
    const cycle = [
      { id: 1, title: 'Extract' },
      { id: 2, title: 'Load' },
      { id: 1, title: 'Extract' },
    ]
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ detail: 'cycle', cycle }), { status: 400 }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const tasks = [make(1, 'Extract'), make(2, 'Load', [1])]
    renderEditor(tasks[0], tasks)

    await userEvent.selectOptions(screen.getByLabelText('Add a dependency'), '2')
    await userEvent.click(screen.getByRole('button', { name: /add/i }))

    const path = await screen.findByRole('list', { name: 'Cycle path' })
    expect(within(path).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Extract',
      'Load',
      'Extract',
    ])
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/tasks\/1\/dependencies\/$/),
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ depends_on_id: 2 }) }),
    )
  })
})
