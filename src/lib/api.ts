export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function api<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(options.headers ?? {}),
    },
  })

  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new ApiError(
      res.status,
      (data as { error?: string }).error || res.statusText
    )
  }
  return data as T
}

export type ChatStreamEvent =
  | { type: "status"; message: string }
  | {
      type: "final"
      reply: string
      needsConfirmation?: boolean
      pendingId?: string
      alternatives?: { label: string; start: string }[]
    }
  | { type: "error"; error: string; status?: number }

/** Consume NDJSON chat stream from POST /api/chat */
export async function streamChat(
  message: string,
  onEvent: (event: ChatStreamEvent) => void
): Promise<ChatStreamEvent & { type: "final" }> {
  const res = await fetch("/api/chat", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message }),
  })

  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new ApiError(
      res.status,
      (data as { error?: string }).error || res.statusText
    )
  }

  const reader = res.body?.getReader()
  if (!reader) throw new ApiError(500, "No response body")

  const decoder = new TextDecoder()
  let buffer = ""
  let finalEvent: (ChatStreamEvent & { type: "final" }) | null = null

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split("\n")
    buffer = lines.pop() ?? ""
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue
      const event = JSON.parse(trimmed) as ChatStreamEvent
      onEvent(event)
      if (event.type === "final") finalEvent = event
      if (event.type === "error") {
        throw new ApiError(event.status ?? 500, event.error)
      }
    }
  }

  if (buffer.trim()) {
    const event = JSON.parse(buffer.trim()) as ChatStreamEvent
    onEvent(event)
    if (event.type === "final") finalEvent = event
    if (event.type === "error") {
      throw new ApiError(event.status ?? 500, event.error)
    }
  }

  if (!finalEvent) throw new ApiError(500, "Chat ended without a reply")
  return finalEvent
}
