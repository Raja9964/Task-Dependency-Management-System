import { describe, expect, it } from 'vitest'
import type { Task } from '../types'
import { layoutGraph } from './graph'

const task = (id: number, dependencies: number[] = []): Task => ({
  id,
  title: `Task ${id}`,
  description: '',
  status: 'pending',
  dependencies,
  dependents: [],
  created_at: '',
  updated_at: '',
})

describe('layoutGraph', () => {
  it('positions every task and points edges from prerequisite to dependent', () => {
    const { nodes, edges } = layoutGraph([task(1), task(2, [1]), task(3, [1, 2])])

    expect(nodes).toHaveLength(3)
    expect(edges.map((e) => `${e.source}->${e.target}`).sort()).toEqual(['1->2', '1->3', '2->3'])

    const x = Object.fromEntries(nodes.map((n) => [n.task.id, n.x]))
    expect(x[1]).toBeLessThan(x[2])
    expect(x[2]).toBeLessThan(x[3])
  })

  it('ignores dependencies on tasks that are not loaded', () => {
    const { edges } = layoutGraph([task(1, [99])])
    expect(edges).toEqual([])
  })
})
