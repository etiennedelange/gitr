import { useEffect, useRef, useState } from 'react'
import { listen } from '@tauri-apps/api/event'
import { useQueryClient } from '@tanstack/react-query'
import { FolderInput, FolderX } from 'lucide-react'
import { api } from '../api'
import { notifyError } from '../hooks'
import { folderName, useAddFolder } from '../lib/addFolder'
import type { Config } from '../types'

/** Tauri's window drag-and-drop events; positions are in physical pixels. */
const ENTER = 'tauri://drag-enter'
const OVER = 'tauri://drag-over'
const DROP = 'tauri://drag-drop'
const LEAVE = 'tauri://drag-leave'

interface DragPayload {
  paths?: string[]
  position?: { x: number; y: number }
}

/** Why a dropped path wasn't added. */
export interface Rejection {
  name: string
  reason: 'file' | 'empty'
  /** More were dropped and refused too. */
  more: number
}

type State = { kind: 'idle' } | { kind: 'over'; group: string | null } | { kind: 'rejected'; rejection: Rejection }

/** The sidebar group under a point, by id and name; the Pinned section isn't one to add to. */
function groupAt(position: DragPayload['position']): { id: string; el: HTMLElement } | null {
  if (!position || typeof document.elementFromPoint !== 'function') return null
  const scale = window.devicePixelRatio || 1
  const el = document.elementFromPoint(position.x / scale, position.y / scale)?.closest<HTMLElement>('.group')
  const id = el?.querySelector<HTMLElement>('.group-head')?.dataset.key?.slice(2)
  return el && id && !id.startsWith(':') ? { id, el } : null
}

/**
 * Folders dragged onto the window are added as a group of their own, or to the sidebar group
 * they're dropped on. A drop that holds no git repository is refused, with a note saying so.
 */
export function DropZone() {
  const qc = useQueryClient()
  const folder = useAddFolder()
  const [state, setState] = useState<State>({ kind: 'idle' })
  const target = useRef<HTMLElement | null>(null)
  const mark = (el: HTMLElement | null) => {
    if (target.current === el) return
    target.current?.classList.remove('drop-target')
    el?.classList.add('drop-target')
    target.current = el
  }
  // The latest add, for the listeners set up once.
  const add = useRef(folder.add)
  add.current = folder.add

  useEffect(() => {
    const groups = () => qc.getQueryData<Config>(['config'])?.groups ?? []
    const hover = (p: DragPayload | null) => {
      const g = groupAt(p?.position)
      mark(g?.el ?? null)
      setState({ kind: 'over', group: g ? (groups().find((x) => x.id === g.id)?.name ?? null) : null })
    }
    const drop = async (p: DragPayload | null) => {
      const g = groupAt(p?.position)
      mark(null)
      setState({ kind: 'idle' })
      const refused: Rejection[] = []
      for (const path of p?.paths ?? []) {
        let info
        try {
          info = await api.inspectFolder(path)
        } catch (e) {
          notifyError(e)
          continue
        }
        if (info.kind === 'notFolder' || info.kind === 'empty')
          refused.push({ name: folderName(path), reason: info.kind === 'notFolder' ? 'file' : 'empty', more: 0 })
        else await add.current(g?.id, path)
      }
      if (refused.length) setState({ kind: 'rejected', rejection: { ...refused[0], more: refused.length - 1 } })
    }
    const subs = [
      listen<DragPayload>(ENTER, (e) => hover(e.payload)),
      listen<DragPayload>(OVER, (e) => hover(e.payload)),
      listen<DragPayload>(DROP, (e) => void drop(e.payload)),
      listen(LEAVE, () => {
        mark(null)
        setState({ kind: 'idle' })
      }),
    ]
    return () => subs.forEach((s) => void s.then((un) => un()).catch(() => {}))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qc])

  if (state.kind === 'over')
    return (
      <div className="drop-overlay" aria-hidden>
        <div className="drop-card">
          <FolderInput className="drop-icon" aria-hidden />
          <span className="empty-title">{state.group ? `Add to ${state.group}` : 'Drop to add the folder'}</span>
          <span className="muted">
            {state.group
              ? 'The repositories in it join this group.'
              : 'A repository, or a folder of them. Drop it on a group in the sidebar to add it there.'}
          </span>
        </div>
      </div>
    )
  if (state.kind === 'rejected') return <Rejected rejection={state.rejection} onClose={() => setState({ kind: 'idle' })} />
  return null
}

export function Rejected({ rejection: r, onClose }: { rejection: Rejection; onClose: () => void }) {
  const ok = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    ok.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="drop-overlay rejected" onClick={onClose}>
      <div
        className="drop-card"
        role="alertdialog"
        aria-labelledby="drop-title"
        aria-describedby="drop-text"
        onClick={(e) => e.stopPropagation()}
      >
        <FolderX className="drop-icon" aria-hidden />
        <span className="empty-title" id="drop-title">
          {r.reason === 'file' ? `“${r.name}” is a file, not a folder` : `“${r.name}” isn’t a git repository`}
        </span>
        <span className="muted" id="drop-text">
          {r.reason === 'file'
            ? 'Drop a repository, or the folder you keep your clones in.'
            : 'There’s no git repository in it or in the folders under it. Drop a repository, or the folder you keep your clones in.'}
          {r.more > 0 && ` ${r.more} more ${r.more === 1 ? 'item was' : 'items were'} left out too.`}
        </span>
        <button ref={ok} className="primary" onClick={onClose}>
          OK
        </button>
      </div>
    </div>
  )
}
