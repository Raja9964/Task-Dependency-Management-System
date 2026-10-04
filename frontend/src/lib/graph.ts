import dagre from '@dagrejs/dagre'
import type { Task } from '../types'

export const NODE_WIDTH = 210
export const NODE_HEIGHT = 60

export interface LaidOutNode {
  task: Task
  x: number
  y: number
}

export interface GraphEdge {
  id: string
  source: string
  target: string
}

// Edges point from prerequisite to dependent so the graph reads left to right.
export function layoutGraph(tasks: Task[]): { nodes: LaidOutNode[]; edges: GraphEdge[] } {
  const g = new dagre.graphlib.Graph()
  g.setGraph({ rankdir: 'LR', nodesep: 20, ranksep: 60, marginx: 20, marginy: 20 })
  g.setDefaultEdgeLabel(() => ({}))

  const ids = new Set(tasks.map((t) => t.id))
  const edges: GraphEdge[] = []

  for (const task of tasks) {
    g.setNode(String(task.id), { width: NODE_WIDTH, height: NODE_HEIGHT })
  }
  for (const task of tasks) {
    for (const dep of task.dependencies) {
      if (!ids.has(dep)) continue
      g.setEdge(String(dep), String(task.id))
      edges.push({ id: `${dep}-${task.id}`, source: String(dep), target: String(task.id) })
    }
  }

  dagre.layout(g)

  const nodes = tasks.map((task) => {
    const { x, y } = g.node(String(task.id))
    return { task, x: x - NODE_WIDTH / 2, y: y - NODE_HEIGHT / 2 }
  })
  return { nodes, edges }
}
