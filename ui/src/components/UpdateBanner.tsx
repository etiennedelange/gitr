import { useEffect, useState } from 'react'
import { listen } from '@tauri-apps/api/event'
import { CircleArrowDown, X } from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api'
import { notifyError } from '../hooks'

/** The startup check waits this long, so it never competes with the first repository refresh. */
export const UPDATE_CHECK_DELAY_MS = 5000
/** Coming back to Gitr checks again once the last check is this old, so switching windows doesn't ask GitHub every time. */
export const UPDATE_RECHECK_MS = 30 * 60 * 1000

/**
 * The update check: a few seconds after startup, then whenever the window comes to the foreground
 * and the last check is over half an hour old. Nothing polls in the background. A failed check stays
 * quiet (the backend logs it); Settings → Check for updates shows errors and refreshes this result.
 */
function useUpdateCheck() {
  const [due, setDue] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setDue(true), UPDATE_CHECK_DELAY_MS)
    return () => clearTimeout(t)
  }, [])
  const qc = useQueryClient()
  useEffect(() => {
    const onForeground = () => {
      const st = qc.getQueryState(['updateCheck'])
      // Before the startup check has run, that check is still to come.
      const last = st ? Math.max(st.dataUpdatedAt, st.errorUpdatedAt) : 0
      if (!st || !last || st.fetchStatus === 'fetching' || Date.now() - last < UPDATE_RECHECK_MS) return
      void qc.refetchQueries({ queryKey: ['updateCheck'] })
    }
    const unlisten = listen('window-focused', onForeground).catch(() => () => {})
    return () => void unlisten.then((fn) => fn())
  }, [qc])
  const check = useQuery({ queryKey: ['updateCheck'], queryFn: api.checkUpdate, enabled: due, staleTime: Infinity, retry: false })
  return check
}

/** Offers a newer version of the direct download. The Store build never shows it. */
export function UpdateBanner() {
  const check = useUpdateCheck()
  const [dismissed, setDismissed] = useState<string | null>(null)
  const install = useMutation({ mutationFn: api.installUpdate, onError: notifyError })

  const update = check.data?.channel === 'direct' ? check.data.available : null
  if (!update || dismissed === update.version) return null
  const updating = install.isPending
  return (
    <div className="banner update" role="status">
      <CircleArrowDown className="ico" aria-hidden />
      <span className="update-text">
        {updating ? `Updating to Gitr ${update.version}` : `Gitr ${update.version} is available.`}
        {updating && <span className="muted">Gitr restarts when the update is installed.</span>}
      </span>
      <span className="actions">
        <button className="small" disabled={updating} onClick={() => api.openReleasePage(update.version).catch(notifyError)}>
          What's new
        </button>
        <button className="small primary" disabled={updating} onClick={() => install.mutate()}>
          {updating ? 'Updating' : 'Restart and update'}
        </button>
        <button
          className="icon"
          title="Dismiss"
          aria-label="Dismiss update"
          disabled={updating}
          onClick={() => setDismissed(update.version)}
        >
          <X className="ico" aria-hidden />
        </button>
      </span>
    </div>
  )
}
