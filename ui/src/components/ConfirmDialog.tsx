import { useEffect, useRef } from 'react'
import { CircleAlert, Info, TriangleAlert } from 'lucide-react'
import { answer, useAsks } from '../lib/confirm'

const ICONS = { info: Info, warning: TriangleAlert, error: CircleAlert }

/** Shows the oldest pending `ask()` question as a modal dialog in Gitr's own styling. */
export function ConfirmDialog() {
  const q = useAsks((s) => s.queue[0])
  if (!q) return null
  // A fresh dialog per question, so focus and the open animation start over.
  return <Question key={q.id} id={q.id} message={q.message} {...q.options} />
}

function Question(props: {
  id: number
  message: string
  title?: string
  kind?: 'info' | 'warning' | 'error'
  okLabel?: string
  cancelLabel?: string
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const ok = useRef<HTMLButtonElement>(null)
  const kind = props.kind ?? 'info'
  const Icon = ICONS[kind]
  const risky = kind !== 'info'

  useEffect(() => {
    const el = dialog.current
    if (!el) return
    const before = document.activeElement as HTMLElement | null
    // Without showModal (jsdom) the dialog still opens, just not modally.
    if (!el.open) {
      if (typeof el.showModal === 'function') el.showModal()
      else el.setAttribute('open', '')
    }
    // A risky action starts on Cancel, so Enter alone never confirms it.
    ;(risky ? cancel : ok).current?.focus()
    return () => {
      if (before?.isConnected) before.focus()
    }
  }, [risky])

  // Paragraphs: the old native dialogs used blank lines to separate the question from the detail.
  const [lead, ...rest] = props.message.split(/\n\s*\n/)
  return (
    <dialog
      ref={dialog}
      className={`confirm-dialog ${kind}`}
      aria-labelledby={`confirm-title-${props.id}`}
      aria-describedby={`confirm-body-${props.id}`}
      onCancel={(e) => {
        e.preventDefault()
        answer(props.id, false)
      }}
      onMouseDown={(e) => {
        // A click on the backdrop (the dialog element itself, outside the panel) cancels.
        if (e.target === dialog.current) answer(props.id, false)
      }}
    >
      <div className="confirm-panel">
        <h2 id={`confirm-title-${props.id}`}>
          <Icon className="ico" aria-hidden />
          <span>{props.title ?? 'Gitr'}</span>
        </h2>
        <div id={`confirm-body-${props.id}`} className="confirm-body selectable">
          <p>{lead}</p>
          {rest.map((p, i) => (
            <p key={i} className="muted">
              {p}
            </p>
          ))}
        </div>
        <div className="dialog-actions">
          <button type="button" ref={cancel} onClick={() => answer(props.id, false)}>
            {props.cancelLabel ?? 'Cancel'}
          </button>
          <button type="button" ref={ok} className={risky ? 'primary danger' : 'primary'} onClick={() => answer(props.id, true)}>
            {props.okLabel ?? 'OK'}
          </button>
        </div>
      </div>
    </dialog>
  )
}
