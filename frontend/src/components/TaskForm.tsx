import { useState, type FormEvent } from 'react'
import { SETTABLE_STATUSES, STATUS_META } from '../lib/status'
import type { TaskInput } from '../types'

interface TaskFormProps {
  initial?: TaskInput
  submitLabel: string
  pending: boolean
  onSubmit: (input: TaskInput) => void
  onCancel?: () => void
  showStatus?: boolean
}

const EMPTY: TaskInput = { title: '', description: '', status: 'pending' }

export function TaskForm({
  initial = EMPTY,
  submitLabel,
  pending,
  onSubmit,
  onCancel,
  showStatus = true,
}: TaskFormProps) {
  const [form, setForm] = useState(initial)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (form.title.trim()) onSubmit({ ...form, title: form.title.trim() })
  }

  return (
    <form onSubmit={submit} className="space-y-4 p-5">
      <label className="block">
        <span className="field-label">Title</span>
        <input
                    required
          maxLength={255}
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          className="input"
          placeholder="e.g. Model staging layer in dbt"
        />
      </label>
      <label className="block">
        <span className="field-label">Description</span>
        <textarea
          rows={3}
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          className="input resize-none"
          placeholder="Optional details"
        />
      </label>
      {showStatus && (
        <label className="block">
          <span className="field-label">Status</span>
        <select
          value={form.status}
          onChange={(e) => setForm({ ...form, status: e.target.value as TaskInput['status'] })}
          className="input"
        >
          {SETTABLE_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_META[s].label}
            </option>
          ))}
          </select>
        </label>
      )}
      <div className="flex justify-end gap-2 pt-1">
        {onCancel && (
          <button type="button" onClick={onCancel} className="btn-secondary">
            Cancel
          </button>
        )}
        <button type="submit" disabled={pending || !form.title.trim()} className="btn-primary">
          {submitLabel}
        </button>
      </div>
    </form>
  )
}
