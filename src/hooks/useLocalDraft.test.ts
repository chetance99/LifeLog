// Node's File is structured-cloneable by the IndexedDB shim used in tests.
import { File as NodeFile } from 'node:buffer'
import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { loadDraft, saveDraftData, type DraftKind } from '@/lib/drafts'
import { useLocalDraft } from './useLocalDraft'

interface DraftData {
  title: string
}

interface Options {
  userId?: string
  data: DraftData
  files?: File[]
  dirty?: boolean
  kind?: DraftKind
  draftId?: string
  enabled?: boolean
  reloadKey?: number
}

const NO_FILES: File[] = []

function uniqueUser(label: string): string {
  return `hook-${label}-${Math.random().toString(36).slice(2)}`
}

function renderDraft(initial: Options) {
  return renderHook(
    (props: Options) =>
      useLocalDraft<DraftData>({
        userId: props.userId,
        kind: props.kind ?? 'goal',
        draftId: props.draftId ?? 'new',
        data: props.data,
        files: props.files ?? NO_FILES,
        dirty: props.dirty ?? false,
        enabled: props.enabled,
        reloadKey: props.reloadKey,
      }),
    { initialProps: initial },
  )
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

describe('useLocalDraft', () => {
  it('shows a stored draft as pending and never overwrites it before it is resolved', async () => {
    const userId = uniqueUser('restore')
    const saved: DraftData = { title: 'Saved goal' }
    await saveDraftData(userId, 'goal', 'new', saved)

    const { result, rerender } = renderDraft({ userId, data: { title: '' } })

    await waitFor(() => expect(result.current.ready).toBe(true))
    expect(result.current.pending?.data).toEqual(saved)
    expect(result.current.savedAt).toBeNull()

    // Even if the form becomes dirty, autosave must wait for a decision.
    rerender({ userId, data: { title: 'Typed before deciding' }, dirty: true })
    await sleep(850)

    const stored = await loadDraft<DraftData>(userId, 'goal', 'new')
    expect(stored?.data).toEqual(saved)
    expect(result.current.savedAt).toBeNull()
  })

  it('autosaves edits after a pending draft is resumed', async () => {
    const userId = uniqueUser('resume')
    await saveDraftData(userId, 'goal', 'new', { title: 'Old goal' })
    const blank: DraftData = { title: '' }

    const { result, rerender } = renderDraft({ userId, data: blank })
    await waitFor(() => expect(result.current.pending).not.toBeNull())

    act(() => result.current.acceptPending())
    expect(result.current.pending).toBeNull()

    const edited: DraftData = { title: 'Resumed goal' }
    rerender({ userId, data: edited, dirty: true })

    await waitFor(
      async () => {
        const stored = await loadDraft<DraftData>(userId, 'goal', 'new')
        expect(stored?.data).toEqual(edited)
      },
      { timeout: 3000, interval: 100 },
    )
    expect(result.current.savedAt).not.toBeNull()
    expect(result.current.saveFailed).toBe(false)
  })

  it('discards a pending draft and then autosaves fresh input', async () => {
    const userId = uniqueUser('discard')
    await saveDraftData(userId, 'goal', 'new', { title: 'Throw away' })
    const blank: DraftData = { title: '' }

    const { result, rerender } = renderDraft({ userId, data: blank })
    await waitFor(() => expect(result.current.pending).not.toBeNull())

    await act(async () => {
      await result.current.discardPending()
    })
    expect(result.current.pending).toBeNull()
    expect(result.current.savedAt).toBeNull()
    await expect(loadDraft(userId, 'goal', 'new')).resolves.toBeNull()

    const fresh: DraftData = { title: 'Fresh goal' }
    rerender({ userId, data: fresh, dirty: true })
    await waitFor(
      async () => {
        const stored = await loadDraft<DraftData>(userId, 'goal', 'new')
        expect(stored?.data).toEqual(fresh)
      },
      { timeout: 3000, interval: 100 },
    )
  })

  it('persists the selected files together with the draft data', async () => {
    const userId = uniqueUser('files')
    const data: DraftData = { title: 'Moment with a photo' }
    const files = [new NodeFile(['hello'], 'cover.txt', { type: 'text/plain' }) as unknown as File]

    const { result } = renderDraft({ userId, kind: 'event', data, files, dirty: true })

    await waitFor(
      async () => {
        const stored = await loadDraft<DraftData>(userId, 'event', 'new')
        expect(stored?.data).toEqual(data)
        expect(stored?.files.map((file) => file.name)).toEqual(['cover.txt'])
      },
      { timeout: 3000, interval: 100 },
    )
    expect(result.current.savedAt).not.toBeNull()
  })

  it('clearDraft deletes the stored draft, for example after a successful save', async () => {
    const userId = uniqueUser('clear')
    await saveDraftData(userId, 'goal', 'new', { title: 'Already saved' })
    const blank: DraftData = { title: '' }

    const { result } = renderDraft({ userId, data: blank })
    await waitFor(() => expect(result.current.pending).not.toBeNull())

    await act(async () => {
      await result.current.clearDraft()
    })

    expect(result.current.pending).toBeNull()
    expect(result.current.savedAt).toBeNull()
    expect(result.current.saveFailed).toBe(false)
    await expect(loadDraft(userId, 'goal', 'new')).resolves.toBeNull()
  })

  it('does not read or write drafts when disabled', async () => {
    const userId = uniqueUser('disabled')
    await saveDraftData(userId, 'goal', 'new', { title: 'Stored goal' })
    const data: DraftData = { title: 'Edit mode content' }

    const { result } = renderDraft({ userId, data, dirty: true, enabled: false })

    await waitFor(() => expect(result.current.ready).toBe(true))
    expect(result.current.pending?.data).toEqual({ title: 'Stored goal' })
    await sleep(850)
    expect(result.current.savedAt).toBeNull()
    expect((await loadDraft<DraftData>(userId, 'goal', 'new'))?.data).toEqual({ title: 'Stored goal' })
  })

  it('does nothing without a signed-in user', async () => {
    const data: DraftData = { title: 'Anonymous typing' }
    const { result } = renderDraft({ data, dirty: true })

    await waitFor(() => expect(result.current.ready).toBe(true))
    await sleep(750)
    expect(result.current.pending).toBeNull()
    expect(result.current.savedAt).toBeNull()
  })

  it('re-reads stored drafts when reloadKey changes, as a reopened dialog would', async () => {
    const userId = uniqueUser('reload')
    const blank: DraftData = { title: '' }

    const { result, rerender } = renderDraft({ userId, data: blank, reloadKey: 0 })
    await waitFor(() => expect(result.current.ready).toBe(true))
    expect(result.current.pending).toBeNull()

    await saveDraftData(userId, 'goal', 'new', { title: 'Saved while the dialog was closed' })
    rerender({ userId, data: blank, reloadKey: 1 })

    await waitFor(() =>
      expect(result.current.pending?.data).toEqual({ title: 'Saved while the dialog was closed' }),
    )
  })

  it('does not create a draft until the user types something', async () => {
    const userId = uniqueUser('idle')
    const blank: DraftData = { title: '' }

    const { result, rerender } = renderDraft({ userId, data: blank, dirty: false })
    await waitFor(() => expect(result.current.ready).toBe(true))
    expect(result.current.pending).toBeNull()

    await sleep(750)
    expect(result.current.savedAt).toBeNull()
    await expect(loadDraft(userId, 'goal', 'new')).resolves.toBeNull()

    const typed: DraftData = { title: 'First words' }
    rerender({ userId, data: typed, dirty: true })
    await waitFor(
      async () => {
        expect((await loadDraft<DraftData>(userId, 'goal', 'new'))?.data).toEqual(typed)
      },
      { timeout: 3000, interval: 100 },
    )
  })
})
