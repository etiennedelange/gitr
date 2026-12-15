import { create } from 'zustand'

/** The options Gitr used with the native `ask` dialog; the in-app dialog takes the same ones. */
export interface AskOptions {
  title?: string
  kind?: 'info' | 'warning' | 'error'
  okLabel?: string
  cancelLabel?: string
}

export interface PendingAsk {
  id: number
  message: string
  options: AskOptions
  resolve: (ok: boolean) => void
}

/** Questions waiting for an answer, oldest first. `ConfirmDialog` shows the first one. */
export const useAsks = create<{ queue: PendingAsk[] }>(() => ({ queue: [] }))

let nextId = 0

/**
 * Asks a yes/no question in an in-app dialog styled like the rest of Gitr (not an OS dialog).
 * Resolves `true` for the OK button, `false` for Cancel, Escape or a click on the backdrop.
 */
export function ask(message: string, options: AskOptions = {}): Promise<boolean> {
  return new Promise((resolve) => {
    const id = ++nextId
    useAsks.setState((s) => ({ queue: [...s.queue, { id, message, options, resolve }] }))
  })
}

/** Answers the question `id` and shows the next one, if any. */
export function answer(id: number, ok: boolean) {
  const pending = useAsks.getState().queue.find((q) => q.id === id)
  if (!pending) return
  useAsks.setState((s) => ({ queue: s.queue.filter((q) => q.id !== id) }))
  pending.resolve(ok)
}
