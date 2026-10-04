import {
  Background,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Panel,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react'
import clsx from 'clsx'
import { useMemo } from 'react'
import { layoutGraph, NODE_HEIGHT, NODE_WIDTH } from '../lib/graph'
import { STATUS_META, STATUS_ORDER } from '../lib/status'
import type { Task } from '../types'

type TaskNodeType = Node<{ task: Task; selected: boolean }, 'task'>

function TaskNode({ data }: NodeProps<TaskNodeType>) {
  const meta = STATUS_META[data.task.status]
  return (
    <div
      style={{ width: NODE_WIDTH, height: NODE_HEIGHT, borderLeftColor: meta.color }}
      className={clsx(
        'flex flex-col justify-center rounded-lg border-l-4 bg-white px-3 shadow-sm ring-1 ring-slate-200 transition hover:shadow-md',
        data.selected && 'ring-2 ring-indigo-500',
      )}
    >
      <Handle type="target" position={Position.Left} className="bg-slate-400!" />
      <p className="truncate text-sm font-medium text-slate-900">{data.task.title}</p>
      <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
        <span className="size-2 rounded-full" style={{ background: meta.color }} />
        {meta.label}
      </p>
      <Handle type="source" position={Position.Right} className="bg-slate-400!" />
    </div>
  )
}

const nodeTypes = { task: TaskNode }

interface Props {
  tasks: Task[]
  selectedId: number | null
  onSelect: (id: number) => void
}

export function GraphView({ tasks, selectedId, onSelect }: Props) {
  const { nodes, edges } = useMemo(() => {
    const layout = layoutGraph(tasks)
    const status = new Map(tasks.map((t) => [String(t.id), t.status]))

    const nodes: TaskNodeType[] = layout.nodes.map(({ task, x, y }) => ({
      id: String(task.id),
      type: 'task',
      position: { x, y },
      width: NODE_WIDTH,
      height: NODE_HEIGHT,
      data: { task, selected: task.id === selectedId },
      draggable: false,
    }))
    const edges: Edge[] = layout.edges.map((edge) => {
      const waiting = status.get(edge.source) !== 'completed'
      const color = waiting ? '#f59e0b' : '#94a3b8'
      return {
        ...edge,
        type: 'smoothstep',
        animated: waiting,
        style: { stroke: color, strokeWidth: 1.5 },
        markerEnd: { type: MarkerType.ArrowClosed, color, width: 18, height: 18 },
      }
    })
    return { nodes, edges }
  }, [tasks, selectedId])

  return (
    <div className="h-[calc(100vh-18rem)] min-h-[460px] overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200 max-sm:h-96 max-sm:min-h-0">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodeClick={(_, node) => onSelect(Number(node.id))}
        nodesConnectable={false}
        fitView
        fitViewOptions={{ padding: 0.06 }}
        minZoom={0.2}
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={20} color="#e2e8f0" />
        <Controls showInteractive={false} />
        <MiniMap
          className="max-sm:hidden"
          pannable
          zoomable
          nodeColor={(node) => STATUS_META[(node as TaskNodeType).data.task.status].color}
        />
        <Panel position="top-left">
          <div className="flex flex-wrap gap-x-3 gap-y-1 rounded-lg bg-white/90 px-3 py-2 text-xs text-slate-600 shadow-sm ring-1 ring-slate-200 backdrop-blur">
            {STATUS_ORDER.map((s) => (
              <span key={s} className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ background: STATUS_META[s].color }} />
                {STATUS_META[s].label}
              </span>
            ))}
            <span className="hidden text-slate-400 sm:inline">
              Arrows point from a prerequisite to the task that needs it
            </span>
          </div>
        </Panel>
      </ReactFlow>
    </div>
  )
}
