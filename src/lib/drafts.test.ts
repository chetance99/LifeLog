// Node's File implementation is structured-cloneable by the IndexedDB shim,
// whereas jsdom's File loses its properties when cloned.
import { File as NodeFile } from 'node:buffer'
import { describe, expect, it } from 'vitest'
import {
  clearUserLocalData,
  deleteDraft,
  draftKey,
  draftKindLabel,
  draftRoute,
  listDrafts,
  loadDraft,
  saveDraftData,
  saveDraftFiles,
  type DraftKind,
} from './drafts'

function uniqueUser(label: string): string {
  return `user-${label}-${Math.random().toString(36).slice(2)}`
}

function fakeFile(name: string, body = 'contents', type = 'text/plain'): File {
  return new NodeFile([body], name, { type }) as unknown as File
}

describe('draft helpers', () => {
  it('builds stable keys and routes for every draft kind', () => {
    expect(draftKey('u1', 'goal', 'new')).toBe('u1:goal:new')
    expect(draftRoute('achievement')).toBe('/achievements/new')
    expect(draftRoute('journal')).toBe('/journal/new')
    expect(draftRoute('goal')).toBe('/goals?new=1')
    expect(draftRoute('event')).toBe('/timeline?new=1')
    expect(draftKindLabel('event')).toBe('Life event')
  })
})

describe('local draft storage', () => {
  it('returns null when nothing is stored for the draft', async () => {
    const userId = uniqueUser('empty')
    await expect(loadDraft(userId, 'goal', 'new')).resolves.toBeNull()
  })

  it('round-trips form data and files, and removes both on delete', async () => {
    const userId = uniqueUser('roundtrip')
    const data = { title: 'Read 12 books', description: 'One a month' }

    const savedAt = await saveDraftData(userId, 'goal', 'new', data)
    const achievementData = { title: 'Ran a 10k', existing: [] }
    await saveDraftData(userId, 'achievement', 'new', achievementData)
    await saveDraftFiles(userId, 'achievement', 'new', [fakeFile('cover.txt'), fakeFile('notes.txt')])

    const goal = await loadDraft<typeof data>(userId, 'goal', 'new')
    expect(goal?.data).toEqual(data)
    expect(goal?.files).toEqual([])
    expect(goal?.updatedAt).toBe(savedAt)

    const achievement = await loadDraft<typeof achievementData>(userId, 'achievement', 'new')
    expect(achievement?.data).toEqual(achievementData)
    expect(achievement?.files.map((file) => file.name)).toEqual(['cover.txt', 'notes.txt'])

    await deleteDraft(userId, 'achievement', 'new')
    await expect(loadDraft(userId, 'achievement', 'new')).resolves.toBeNull()
    // Deleting one draft must not touch sibling drafts of the same user.
    await expect(loadDraft(userId, 'goal', 'new')).resolves.not.toBeNull()
  })

  it('replaces the previously stored files when the selection changes', async () => {
    const userId = uniqueUser('replace')
    await saveDraftData(userId, 'event', 'new', { title: 'Moved city' })
    await saveDraftFiles(userId, 'event', 'new', [fakeFile('first.txt'), fakeFile('second.txt')])
    await saveDraftFiles(userId, 'event', 'new', [fakeFile('only.txt')])

    const draft = await loadDraft(userId, 'event', 'new')
    expect(draft?.files.map((file) => file.name)).toEqual(['only.txt'])
  })

  it('lists drafts for one user, newest first, without leaking other users', async () => {
    const alice = uniqueUser('alice')
    const bob = uniqueUser('bob')
    await saveDraftData(alice, 'goal', 'new', { title: 'Older goal' })
    await new Promise((resolve) => setTimeout(resolve, 5))
    await saveDraftData(alice, 'journal', 'new', { title: '' })
    await saveDraftData(bob, 'goal', 'new', { title: 'Bob goal' })

    const drafts = await listDrafts(alice)
    expect(drafts.map((draft) => draft.kind)).toEqual(['journal', 'goal'])
    expect(drafts[0].title).toBe('Untitled draft')
    expect(drafts[1].title).toBe('Older goal')
    expect((await listDrafts(bob)).map((draft) => draft.title)).toEqual(['Bob goal'])
  })

  it('clears every draft and file for one user only', async () => {
    const userId = uniqueUser('clear')
    const other = uniqueUser('other')
    await saveDraftData(userId, 'goal', 'new', { title: 'Mine' })
    await saveDraftData(userId, 'event', 'new', { title: 'My event' })
    await saveDraftFiles(userId, 'event', 'new', [fakeFile('a.txt')])
    await saveDraftData(other, 'goal', 'new', { title: 'Theirs' })
    await saveDraftData(other, 'event', 'new', { title: 'Their event' })
    await saveDraftFiles(other, 'event', 'new', [fakeFile('b.txt')])

    await clearUserLocalData(userId)

    await expect(loadDraft(userId, 'goal', 'new')).resolves.toBeNull()
    await expect(loadDraft(userId, 'event', 'new')).resolves.toBeNull()
    const otherDraft = await loadDraft<{ title: string }>(other, 'goal', 'new')
    expect(otherDraft?.data.title).toBe('Theirs')
    expect((await loadDraft(other, 'event', 'new'))?.files.map((file) => file.name)).toEqual(['b.txt'])
  })

  it('keeps drafts of different kinds under the same id separate', async () => {
    const userId = uniqueUser('kinds')
    const kinds: DraftKind[] = ['achievement', 'journal', 'goal', 'event']
    for (const kind of kinds) await saveDraftData(userId, kind, 'new', { title: kind })
    for (const kind of kinds) {
      expect((await loadDraft<{ title: string }>(userId, kind, 'new'))?.data.title).toBe(kind)
    }
  })
})
