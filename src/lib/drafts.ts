import { openDB, type DBSchema, type IDBPDatabase } from 'idb'

export type DraftKind = 'achievement' | 'journal' | 'goal' | 'event'

export interface DraftRecord<T = unknown> {
  key: string
  userId: string
  kind: DraftKind
  draftId: string
  data: T
  updatedAt: number
}

export interface DraftFileRecord {
  id: string
  draftKey: string
  userId: string
  file: File
}

interface LifeLogDB extends DBSchema {
  drafts: {
    key: string
    value: DraftRecord
    indexes: { 'by-user': string }
  }
  draftFiles: {
    key: string
    value: DraftFileRecord
    indexes: { 'by-user': string; 'by-draft': string }
  }
}

const DB_NAME = 'lifelog-local'
const DB_VERSION = 1
let dbPromise: Promise<IDBPDatabase<LifeLogDB>> | null = null

function getDb() {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('Local drafts are unavailable.'))
  if (!dbPromise) {
    dbPromise = openDB<LifeLogDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('drafts')) {
          const store = db.createObjectStore('drafts', { keyPath: 'key' })
          store.createIndex('by-user', 'userId')
        }
        if (!db.objectStoreNames.contains('draftFiles')) {
          const store = db.createObjectStore('draftFiles', { keyPath: 'id' })
          store.createIndex('by-user', 'userId')
          store.createIndex('by-draft', 'draftKey')
        }
      },
    })
  }
  return dbPromise
}

export function draftKey(userId: string, kind: DraftKind, draftId: string): string {
  return `${userId}:${kind}:${draftId}`
}

export interface LoadedDraft<T> {
  data: T
  files: File[]
  updatedAt: number
}

export async function saveDraftData<T>(
  userId: string,
  kind: DraftKind,
  draftId: string,
  data: T,
): Promise<number> {
  const db = await getDb()
  const updatedAt = Date.now()
  await db.put('drafts', {
    key: draftKey(userId, kind, draftId),
    userId,
    kind,
    draftId,
    data,
    updatedAt,
  })
  return updatedAt
}

export async function saveDraftFiles(
  userId: string,
  kind: DraftKind,
  draftId: string,
  files: File[],
): Promise<void> {
  const db = await getDb()
  const key = draftKey(userId, kind, draftId)
  const tx = db.transaction('draftFiles', 'readwrite')
  const index = tx.store.index('by-draft')
  const existingKeys = await index.getAllKeys(key)
  await Promise.all(existingKeys.map((fileKey) => tx.store.delete(fileKey)))
  await Promise.all(
    files.map((file, i) =>
      tx.store.put({
        id: `${key}:${i}:${crypto.randomUUID()}`,
        draftKey: key,
        userId,
        file,
      }),
    ),
  )
  await tx.done
}

export async function loadDraft<T>(
  userId: string,
  kind: DraftKind,
  draftId: string,
): Promise<LoadedDraft<T> | null> {
  try {
    const db = await getDb()
    const key = draftKey(userId, kind, draftId)
    const record = await db.get('drafts', key)
    if (!record) return null
    const fileRecords = await db.getAllFromIndex('draftFiles', 'by-draft', key)
    return {
      data: record.data as T,
      files: fileRecords.map((item) => item.file),
      updatedAt: record.updatedAt,
    }
  } catch {
    return null
  }
}

export async function deleteDraft(userId: string, kind: DraftKind, draftId: string): Promise<void> {
  try {
    const db = await getDb()
    const key = draftKey(userId, kind, draftId)
    const tx = db.transaction(['drafts', 'draftFiles'], 'readwrite')
    await tx.objectStore('drafts').delete(key)
    const fileIndex = tx.objectStore('draftFiles').index('by-draft')
    const fileKeys = await fileIndex.getAllKeys(key)
    await Promise.all(fileKeys.map((fileKey) => tx.objectStore('draftFiles').delete(fileKey)))
    await tx.done
  } catch {
    // Draft cleanup must never block sign-out or saving.
  }
}

export interface DraftSummary {
  kind: DraftKind
  draftId: string
  updatedAt: number
  title: string
}

export async function listDrafts(userId: string): Promise<DraftSummary[]> {
  try {
    const db = await getDb()
    const records = await db.getAllFromIndex('drafts', 'by-user', userId)
    return records
      .map((record) => {
        const data = record.data as { title?: string; name?: string } | null
        return {
          kind: record.kind,
          draftId: record.draftId,
          updatedAt: record.updatedAt,
          title: (data?.title || data?.name || 'Untitled draft').toString(),
        }
      })
      .sort((a, b) => b.updatedAt - a.updatedAt)
  } catch {
    return []
  }
}

/** Removes every local draft and draft attachment for one user. */
export async function clearUserLocalData(userId: string): Promise<void> {
  try {
    const db = await getDb()
    const tx = db.transaction(['drafts', 'draftFiles'], 'readwrite')
    const draftKeys = await tx.objectStore('drafts').index('by-user').getAllKeys(userId)
    const fileKeys = await tx.objectStore('draftFiles').index('by-user').getAllKeys(userId)
    await Promise.all([
      ...draftKeys.map((key) => tx.objectStore('drafts').delete(key)),
      ...fileKeys.map((key) => tx.objectStore('draftFiles').delete(key)),
    ])
    await tx.done
  } catch {
    // Best effort. Sign-out continues even if IndexedDB is unavailable.
  }
}

/** Removes any Cache Storage entries outside the Workbox precache. */
export async function clearPrivateCaches(): Promise<void> {
  try {
    if (typeof caches === 'undefined') return
    const keys = await caches.keys()
    await Promise.all(
      keys
        .filter((key) => !key.includes('workbox-precache'))
        .map((key) => caches.delete(key)),
    )
  } catch {
    // Cache Storage can be unavailable in private browsing contexts.
  }
}

export function draftKindLabel(kind: DraftKind): string {
  return { achievement: 'Achievement', journal: 'Journal entry', goal: 'Goal', event: 'Life event' }[kind]
}

export function draftRoute(kind: DraftKind): string {
  switch (kind) {
    case 'achievement':
      return '/achievements/new'
    case 'journal':
      return '/journal/new'
    case 'goal':
      return '/goals?new=1'
    case 'event':
      return '/timeline?new=1'
  }
}
