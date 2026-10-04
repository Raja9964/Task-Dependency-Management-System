import type { CycleStep } from '../types'

export const API_URL =
  import.meta.env.VITE_API_URL?.replace(/\/$/, '') ?? 'http://localhost:8101/api'

export const DEMO_MODE = import.meta.env.VITE_DEMO === 'true'

export class ApiError extends Error {
  readonly status: number
  readonly cycle: CycleStep[] | null

  constructor(status: number, message: string, cycle: CycleStep[] | null = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.cycle = cycle
  }
}

export function errorMessage(status: number, body: unknown): string {
  if (body && typeof body === 'object') {
    const record = body as Record<string, unknown>
    if (typeof record.detail === 'string') return record.detail
    const messages = Object.values(record).flatMap((value) =>
      Array.isArray(value) ? value.map(String) : typeof value === 'string' ? [value] : [],
    )
    if (messages.length) return messages.join(' ')
  }
  return `Request failed with status ${status}`
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init.headers },
    })
  } catch {
    throw new ApiError(0, `Can't reach the API at ${API_URL}. Is the backend running?`)
  }

  if (response.status === 204) return undefined as T

  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const cycle = (body as { cycle?: CycleStep[] } | null)?.cycle ?? null
    throw new ApiError(response.status, errorMessage(response.status, body), cycle)
  }
  return body as T
}
