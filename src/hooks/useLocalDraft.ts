import { useCallback, useEffect, useRef, useState } from 'react'
import {
  deleteDraft,
  loadDraft,
  saveDraftData,
  saveDraftFiles,
  type DraftKind,
} from '@/lib/drafts'

export interface PendingDraft<T> {
  data: T
  files: File[]
  updatedAt: number
}

interface UseLocalDraftOptions<T> {
  userId: string | undefined
  kind: DraftKind
  draftId: string
  data: T
  files: File[]
  /** True when the form has unsaved changes. */
  dirty: boolean
  enabled?: boolean
  /**
   * Change this value to re-read the stored draft (for dialogs that stay
   * mounted while closed, so a draft saved in a previous open is noticed).
   */
  reloadKey?: string | number
}

export interface LocalDraftControls<T> {
  ready: boolean
  pending: PendingDraft<T> | null
  savedAt: number | null
  saveFailed: boolean
  acceptPending: () => void
  discardPending: () => Promise<void>
  clearDraft: () => Promise<void>
}

const SAVE_DELAY_MS = 650

/**
 * Persists new-content forms to IndexedDB while online or offline. Auto-save
 * waits until any previously saved draft is resumed or discarded, so a blank
 * form can never overwrite a recoverable draft.
 */
export function useLocalDraft<T>({
  userId,
  kind,
  draftId,
  data,
  files,
  dirty,
  enabled = true,
  reloadKey = 0,
}: UseLocalDraftOptions<T>): LocalDraftControls<T> {
  const [ready, setReady] = useState(false)
  const [pending, setPending] = useState<PendingDraft<T> | null>(null)
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const [saveFailed, setSaveFailed] = useState(false)
  const resolvedRef = useRef(false)

  useEffect(() => {
    let alive = true
    resolvedRef.current = false
    setReady(false)
    setPending(null)
    setSavedAt(null)
    setSaveFailed(false)

    if (!userId) {
      resolvedRef.current = true
      setReady(true)
      return
    }

    void loadDraft<T>(userId, kind, draftId).then((draft) => {
      if (!alive) return
      if (draft) {
        setPending({ data: draft.data, files: draft.files, updatedAt: draft.updatedAt })
        resolvedRef.current = false
      } else {
        resolvedRef.current = true
      }
      setReady(true)
    })

    return () => {
      alive = false
    }
    // draftId is stable for a given new-content page mount. reloadKey lets
    // always-mounted dialogs pick up drafts saved during an earlier open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, kind, draftId, reloadKey])

  const acceptPending = useCallback(() => {
    resolvedRef.current = true
    setPending(null)
    setSavedAt(Date.now())
  }, [])

  const discardPending = useCallback(async () => {
    if (userId) await deleteDraft(userId, kind, draftId)
    resolvedRef.current = true
    setPending(null)
    setSavedAt(null)
    setSaveFailed(false)
  }, [userId, kind, draftId])

  const clearDraft = useCallback(async () => {
    if (userId) await deleteDraft(userId, kind, draftId)
    resolvedRef.current = true
    setPending(null)
    setSavedAt(null)
    setSaveFailed(false)
  }, [userId, kind, draftId])

  // Debounced form data autosave.
  useEffect(() => {
    if (!userId || !enabled || !ready || !dirty || pending || !resolvedRef.current) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      saveDraftData(userId, kind, draftId, data)
        .then((at) => {
          if (cancelled) return
          setSavedAt(at)
          setSaveFailed(false)
        })
        .catch(() => {
          if (!cancelled) setSaveFailed(true)
        })
    }, SAVE_DELAY_MS)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [userId, kind, draftId, data, enabled, ready, dirty, pending])

  // Files are only rewritten when the selected-files list changes.
  useEffect(() => {
    if (!userId || !enabled || !ready || !dirty || pending || !resolvedRef.current) return
    saveDraftFiles(userId, kind, draftId, files)
      .then(() => setSaveFailed(false))
      .catch(() => setSaveFailed(true))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files, userId, kind, draftId, enabled, ready, dirty, pending])

  return { ready, pending, savedAt, saveFailed, acceptPending, discardPending, clearDraft }
}
